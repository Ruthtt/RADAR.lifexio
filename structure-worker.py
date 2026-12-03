"""Local linear-RNA thermodynamics. No ADAR activity or leakage prediction."""
import json
import math
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent / 'tools' / 'python'))
import RNA


def rna(sequence):
    return sequence.replace('T', 'U')


def model(temperature):
    md = RNA.md()
    md.temperature = temperature
    return md


def partners(db):
    """ViennaRNA returns cofold brackets without the strand separator."""
    stack, result = [], {}
    for i, b in enumerate(db):
        if b == '(':
            stack.append(i)
        elif b == ')':
            j = stack.pop()
            result[j], result[i] = i, j
    return result


def opening_energy(sequence, left, right, temperature, ensemble):
    fc = RNA.fold_compound(rna(sequence), model(temperature))
    fc.constraints_add('.' * left + 'x' * (right - left) + '.' * (len(sequence) - right), RNA.CONSTRAINT_DB_DEFAULT)
    _, mfe = fc.mfe()
    fc.exp_params_rescale(mfe)
    _, constrained = fc.pf()
    energy = constrained - ensemble
    if not math.isfinite(energy):
        raise ValueError('non-finite opening energy')
    return round(max(0, energy), 3)


def fold(sequence, temperature, edit, left, right):
    fc = RNA.fold_compound(rna(sequence), model(temperature))
    db, mfe = fc.mfe()
    fc.exp_params_rescale(mfe)
    _, ensemble = fc.pf()
    matrix = fc.bpp()
    unpaired = [max(0.0, min(1.0, 1 - sum(matrix[j][i] if j < i else matrix[i][j]
                for j in range(1, len(sequence) + 1) if j != i))) for i in range(1, len(sequence) + 1)]
    p = partners(db)
    return {'dotBracket': db, 'mfe': round(mfe, 3), 'ensembleFreeEnergy': round(ensemble, 3),
            'switchAUnpairedProbability': round(unpaired[edit], 5),
            'centralMeanUnpairedProbability': round(sum(unpaired[left:right]) / (right - left), 5),
            'centralOpeningEnergyKcalMol': opening_energy(sequence, left, right, temperature, ensemble),
            'centralStart': left + 1, 'centralEnd': right,
            'centralSelfPairedPositionsInMFE': sum(i in p for i in range(left, right)),
            'centralPositions': [{'position': i + 1, 'base': rna(sequence[i]),
                                  'unpairedProbability': round(unpaired[i], 5),
                                  'selfPartnerPositionInMFE': p[i] + 1 if i in p else None}
                                 for i in range(left, right)]}


def cofold(first, second, temperature, indices, mapping, edit, target_offset=0):
    fc = RNA.fold_compound(rna(first) + '&' + rna(second), model(temperature))
    db, mfe = fc.mfe()
    p, n = partners(db), len(first)
    positions = []
    for core_i, first_i in indices:
        mapped = mapping[core_i]
        intended = None if mapped is None else mapped + target_offset
        actual = p.get(first_i)
        if actual is None:
            state, partner = 'unpaired', None
        elif actual < n:
            state, partner = 'self', actual + 1
        else:
            partner = actual - n + 1
            state = 'intended_target' if intended is not None and actual == n + intended else 'alternative_target'
        positions.append({'sensorPosition': core_i + 1, 'firstStrandPosition': first_i + 1,
                          'switch': core_i == edit, 'state': state, 'partnerPosition': partner,
                          'expectedSecondStrandPosition': intended + 1 if intended is not None else None})
    count = sum(not x['switch'] and x['state'] == 'intended_target' for x in positions)
    denominator = sum(not x['switch'] for x in positions)
    left = [x for x in positions if x['sensorPosition'] < edit + 1]
    right = [x for x in positions if x['sensorPosition'] > edit + 1]
    def run(values):
        count = 0
        for x in values:
            if x['state'] != 'intended_target':
                break
            count += 1
        return count
    return {'status': 'completed', 'dotBracket': db[:n] + '&' + db[n:], 'mfe': round(mfe, 3),
            'expectedCentralPairsInMFE': count, 'centralPositionsExceptSwitch': denominator,
            'switchAdjacentExpectedRunLeft': run(reversed(left)),
            'switchAdjacentExpectedRunRight': run(right), 'centralPositions': positions,
            'secondStrandTargetOffset': target_offset, 'switchExcludedFromPairCounts': True}


def homodimer(sequence, temperature, monomer_mfe):
    if len(sequence) * 2 > 900:
        return {'status': 'not_assessed_length', 'reason': 'two inserts exceed 900 nt'}
    fc = RNA.fold_compound(rna(sequence) + '&' + rna(sequence), model(temperature))
    db, mfe = fc.mfe()
    n = len(sequence)
    return {'status': 'completed', 'dotBracket': db[:n] + '&' + db[n:],
            'mfe': round(mfe, 3), 'formationMFEDelta': round(mfe - 2 * monomer_mfe, 3),
            'concentrationModel': False, 'leakagePrediction': False}


def analyze(item):
    temperature = item.get('temperature', 37)
    sensor, target, context = item['sensor'], item['target'], item['context']
    edit = item['editIndex']
    left, right = max(0, edit - 10), min(len(sensor), edit + 11)
    sf = fold(sensor, temperature, edit, left, right)
    tl, tr = item['openingStart'], item['openingEnd']
    tf = fold(context, temperature, item['targetEditContextIndex'], tl, tr)
    tf.pop('switchAUnpairedProbability')
    tf.update({'inputStart': item['contextStart'], 'inputEnd': item['contextEnd'],
               'openingInputStart': item['contextStart'] + tl,
               'openingInputEnd': item['contextStart'] + tr - 1})
    indices = [(i, i) for i in range(left, right)]
    bare = cofold(sensor, target, temperature, indices, item['mapping'], edit)
    core_context = cofold(sensor, context, temperature, indices, item['mapping'], edit, item['targetContextOffset'])
    offset = item['insertSensorOffset']
    insert = item['insert']
    if insert == sensor:
        insert_fold, bound = sf, core_context
    else:
        insert_fold = fold(insert, temperature, item['insertEditIndex'], left + offset, right + offset)
        if len(insert) + len(context) <= 900:
            bound = cofold(insert, context, temperature, [(i, i + offset) for i in range(left, right)],
                           item['mapping'], edit, item['targetContextOffset'])
        else:
            bound = {'status': 'not_assessed_length', 'reason': 'insert plus target context exceeds 900 nt'}
    baseline = item.get('gateOnlySensor', sensor)
    baseline_fold = sf if baseline == sensor else fold(baseline, temperature, edit, left, right)
    baseline_bound = core_context if baseline == sensor else cofold(baseline, context, temperature, indices, item['mapping'], edit, item['targetContextOffset'])
    stage_folds = [('gate_only', baseline, baseline_fold, baseline_bound), ('final_sensor', sensor, sf, core_context)]
    if insert != sensor:
        stage_folds.append(('assembled_insert', insert, insert_fold, bound))
    stages = [{'stage': name, 'sequence': seq, **f, 'boundContext': b} for name, seq, f, b in stage_folds]
    local = []
    for k, i in enumerate(range(left, right)):
        mapped = item['mapping'][i]
        local.append({'sensorPosition': i + 1, 'relativeToEdit': i - edit, 'base': rna(sensor[i]),
                      'switch': i == edit, 'targetInputPosition': None if mapped is None else item['targetStart'] + mapped,
                      'targetBase': None if mapped is None else rna(target[mapped]),
                      'freeSensor': sf['centralPositions'][k], 'freeInsert': insert_fold['centralPositions'][k],
                      'boundCore': core_context['centralPositions'][k],
                      'boundInsert': bound['centralPositions'][k] if bound['status'] == 'completed' else None})
    result = {'status': 'completed', 'analysisVersion': 'linear-structure-v3', 'engine': 'ViennaRNA',
              'version': RNA.__version__, 'temperatureC': temperature,
              'model': 'Turner2004 defaults; linear RNAs; no pseudoknots, proteins or concentration model',
              'sensor': sf, 'targetContext': tf, 'cofold': bare,
              'contextCofold': core_context, 'assemblyContextCofold': bound,
              'homodimer': homodimer(insert, temperature, insert_fold['mfe']),
              'stageComparison': stages, 'localSwitch': local,
              'stageEffects': {
                  'repairs': {'sequenceChanged': baseline != sensor,
                              'centralOpeningEnergyDelta': round(sf['centralOpeningEnergyKcalMol'] - baseline_fold['centralOpeningEnergyKcalMol'], 3),
                              'expectedCentralPairsDelta': core_context['expectedCentralPairsInMFE'] - baseline_bound['expectedCentralPairsInMFE']},
                  'assembly': {'sequenceChanged': insert != sensor,
                               'centralOpeningEnergyDelta': round(insert_fold['centralOpeningEnergyKcalMol'] - sf['centralOpeningEnergyKcalMol'], 3),
                               'expectedCentralPairsDelta': bound['expectedCentralPairsInMFE'] - core_context['expectedCentralPairsInMFE'] if bound['status'] == 'completed' else None}},
              'activityPrediction': False, 'leakagePrediction': False, 'includedInScore': False,
              'interpretation': 'Free-state pairing is not ADAR activity; bound-state MFE is not binding or editing probability. Switch A:C excluded from canonical pair counts.'}
    if insert != sensor:
        result['insert'] = insert_fold
    return result


for line in sys.stdin:
    item = None
    try:
        item = json.loads(line)
        print(json.dumps({'id': item['id'], 'result': analyze(item)}, allow_nan=False), flush=True)
    except Exception as exc:
        print(json.dumps({'id': item.get('id') if isinstance(item, dict) else None, 'error': str(exc)}), flush=True)
