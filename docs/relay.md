# Running a team relay

Studios on the same network find each other on their own. When a teammate is on another network,
both Studios meet at a relay, `doyen-relay`, and then try to connect directly. When they can't, the
relay carries their connection. Everything it carries is encrypted with the team's key, so it never
sees the project.

Doyen doesn't run a public relay yet (#141), so for now a team runs its own. It takes a small Linux
server and about ten minutes.

## What you need

- A Linux server with a public address: the smallest plan of any cloud or VPS host is enough.
- A computer with Go 1.26 and this repository, to build the relay once.

## Steps

1. Build it for the server (most servers are `amd64`; use `arm64` for an ARM server):

   ```sh
   cd studio/app
   GOOS=linux GOARCH=amd64 go build -o doyen-relay ./cmd/doyen-relay
   ```

2. Copy it to the server:

   ```sh
   scp doyen-relay you@your-server:/tmp/
   ssh you@your-server 'sudo install /tmp/doyen-relay /usr/local/bin/'
   ```

3. Open port 7447 for both TCP and UDP, in the server's firewall and in the host's control panel
   if it has one:

   ```sh
   sudo ufw allow 7447/tcp
   sudo ufw allow 7447/udp
   ```

4. Run it as a service, so it starts again after a restart. Put your server's public IP or domain
   name after `-public`; most cloud servers don't see their own public address.

   ```ini
   # /etc/systemd/system/doyen-relay.service
   [Unit]
   Description=Doyen team relay
   After=network-online.target
   Wants=network-online.target

   [Service]
   ExecStart=/usr/local/bin/doyen-relay -port 7447 -key /var/lib/doyen-relay/relay.key -public relay.example.com
   StateDirectory=doyen-relay
   DynamicUser=yes
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```

   ```sh
   sudo systemctl daemon-reload
   sudo systemctl enable --now doyen-relay
   ```

5. Read the address it printed, and paste the first line into Studio's Team card, under "A teammate
   on another network?":

   ```sh
   journalctl -u doyen-relay | tail
   ```

   It looks like `/dns/relay.example.com/tcp/7447/p2p/12D3KooW…`.

The key file keeps that address the same from run to run, so don't delete it. Teammates who
already joined get the relay at their next sync; anyone else gets it in a new invite.

## What it costs

The relay only carries a connection when the two computers can't reach each other directly. Then
it carries the files that sync, nothing else. A team syncing documents and code uses little data; a
team syncing large videos through the relay uses more.
