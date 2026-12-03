# 腾讯轻量云部署

下面的方案面向 Ubuntu 22.04/24.04 轻量应用服务器，使用 Node.js、Nginx 和 systemd。应用进程只监听本机 `127.0.0.1:8765`，公网访问由 Nginx 代理；这样不会直接把 Node 端口暴露到互联网。

## 1. 准备服务器

建议至少使用 2 vCPU、8 GB 内存和 50 GB 可用磁盘；4 vCPU 会更适合建立索引。成熟转录本 FASTA、BLAST 索引和临时文件会占用较多空间；如果还要建立人/小鼠基因组库，需要额外磁盘。

在腾讯云控制台放通 TCP 80/443。SSH 登录后执行：

```bash
sudo apt update
sudo apt install -y ca-certificates curl git nginx build-essential python3 python3-venv
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node --version
```

## 2. 安装项目

把项目上传到 `/opt/radar`（可用 Git、SCP 或腾讯云文件上传），然后：

```bash
sudo mkdir -p /opt/radar
sudo chown -R "$USER":"$USER" /opt/radar
cd /opt/radar
npm install --omit=dev
sudo useradd --system --home /opt/radar --shell /usr/sbin/nologin radar 2>/dev/null || true
sudo chown -R radar:radar /opt/radar
```

本项目没有 Node 外部依赖；`npm install` 主要用于统一检查环境。

## 3. 建立 BLAST 和成熟转录本库

只使用当前网页的人/小鼠成熟转录本匹配时，运行：

```bash
cd /opt/radar
node setup-transcriptomes.js
```

脚本会下载 Linux 版 BLAST+、人和小鼠 Ensembl 115 cDNA/ncRNA，合并并建立索引。服务器不需要运行 `setup-references.js`，除非还要启用旧的基因组匹配接口；基因组库会显著增加磁盘占用。

如果需要 RNA 结构评分并且系统没有可用的 ViennaRNA Python 包：

```bash
cd /opt/radar
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install ViennaRNA==2.7.2
RADAR_PYTHON=/opt/radar/.venv/bin/python node setup-structure.js
```

## 4. 配置服务

复制环境变量模板并填写域名：

```bash
sudo cp deploy/radar.env.example /etc/radar.env
sudo nano /etc/radar.env
```

至少修改：

```text
RADAR_ALLOWED_HOSTS=你的域名,127.0.0.1:8765
RADAR_ALLOWED_ORIGINS=https://你的域名
```

没有域名时可以暂时使用服务器公网 IP，例如 `http://119.29.207.251`，但正式使用建议配置域名和 HTTPS。

安装 systemd 单元：

```bash
sudo cp deploy/radar.service /etc/systemd/system/radar.service
sudo systemctl daemon-reload
sudo systemctl enable --now radar
sudo systemctl status radar
curl http://127.0.0.1:8765/api/health
```

## 5. 配置 Nginx

将模板中的 `radar.example.com` 换成实际域名：

```bash
sudo cp deploy/nginx-radar.conf /etc/nginx/sites-available/radar
sudo sed -i 's/radar.example.com/你的域名/g' /etc/nginx/sites-available/radar
sudo ln -s /etc/nginx/sites-available/radar /etc/nginx/sites-enabled/radar
sudo nginx -t
sudo systemctl reload nginx
```

然后访问 `http://你的域名/`。HTTPS 可以用腾讯云证书或 Certbot 配置；配置 HTTPS 后把 `/etc/radar.env` 的 `RADAR_ALLOWED_ORIGINS` 改成 `https://你的域名`。

## 6. 运行检查

```bash
curl -I http://你的域名/
curl http://你的域名/api/health
sudo journalctl -u radar -f
```

网页提交任务后，浏览器会轮询 `/api/jobs/<id>`。BLAST 和结构分析在服务器本地执行，输入序列不会被发送到外部 BLAST 服务。

## 安全边界

当前项目没有用户账户系统。Nginx 代理后仍然是“拿到网址即可使用”的部署方式；如果需要多人使用，应在 Nginx 前增加腾讯云访问控制、VPN、IP 白名单或 Basic Auth。不要把 `/etc/radar.env`、BLAST 数据目录或登录令牌提交到 Git。
