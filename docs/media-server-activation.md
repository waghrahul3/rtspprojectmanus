# Dedicated media-server activation

## 1. Provision the host

Use an Ubuntu 24.04 host with a public IP, a DNS record for a dedicated media subdomain, and enough CPU, memory, disk, and outbound bandwidth for the expected number of concurrent transcodes. Install Node.js 20 or later, `ffmpeg`, and Nginx. Create the non-login service account and protected storage location with the following commands.

```bash
sudo useradd --system --home /opt/rtsp-media --shell /usr/sbin/nologin rtspmedia
sudo install -d -o rtspmedia -g rtspmedia -m 0750 /opt/rtsp-media /var/lib/rtsp-media/hls /etc/rtsp-media
sudo apt-get update && sudo apt-get install -y ffmpeg nginx certbot python3-certbot-nginx
```

## 2. Install the configurable media service

Copy the contents of this repository’s `media-server/` directory to `/opt/rtsp-media`. Copy `config.example.json` to `/etc/rtsp-media/config.json`, change ownership to `rtspmedia`, and set mode `0640`. Generate a long random API key, set `server.publicBaseUrl` to the exact HTTPS media URL, list the web application origin in `cors.allowedOrigins`, and tune the HLS, stream, and storage sections for the operational budget. Do not commit or paste the deployed configuration file into source control.

```bash
sudo cp /opt/rtsp-media/config.example.json /etc/rtsp-media/config.json
sudo chown rtspmedia:rtspmedia /etc/rtsp-media/config.json
sudo chmod 0640 /etc/rtsp-media/config.json
openssl rand -base64 48
```

The `streams.maxConcurrent` setting is the first safety control for host capacity. Start with a conservative value and increase only after measuring CPU, memory, latency, and outbound traffic under representative cameras. `hls.segmentSeconds`, `hls.playlistSize`, video codec, CRF, preset, optional audio, and restart policy are all configurable without application code changes.

## 3. Terminate HTTPS and keep the control API private

Copy `media-server/nginx/rtsp-media.conf` to `/etc/nginx/sites-available/rtsp-media`, change the hostname and the allowlisted private CIDR, create its symlink in `sites-enabled`, and obtain a certificate. The `/v1/` management API and `/health` must stay on a private network or a precise allowlist. `/hls/` can be public over HTTPS because access is constrained by per-stream playback tokens.

```bash
sudo ln -s /etc/nginx/sites-available/rtsp-media /etc/nginx/sites-enabled/rtsp-media
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d media.example.com
```

## 4. Enable process supervision and verify recovery

Install the supplied unit file, then enable it. Confirm the service starts automatically after a reboot and inspect structured logs before connecting production cameras.

```bash
sudo cp /opt/rtsp-media/systemd/rtsp-media.service /etc/systemd/system/rtsp-media.service
sudo systemctl daemon-reload
sudo systemctl enable --now rtsp-media
sudo systemctl status rtsp-media
sudo journalctl -u rtsp-media -n 100 --no-pager
```

## 5. Connect the web application

In the application settings, set `MEDIA_SERVER_URL` to the HTTPS base URL and `MEDIA_SERVER_API_KEY` to the random value configured as `security.apiKey`. The app uses these values only on the server to control processes; RTSP URLs and the media API key never reach the browser. Then add a camera source, start it, and confirm its status reaches `connecting` and then `live` in the dashboard. Finally, verify the HLS player and the one-second dashboard refresh against a real camera.

## 6. Operate safely

Monitor `GET /health` from a private monitor, `systemctl status`, process logs, disk use under `/var/lib/rtsp-media/hls`, CPU, memory, and outbound traffic. After changing the JSON configuration, validate its syntax, restart the service, and expect active HLS sessions to reconnect. If storage becomes constrained, stop the affected camera through the application first; remove only confirmed stale per-stream directories if recovery is required.
