# Local setup

Install Node 24 with npm and Git. Clone the private repository using your own GitHub account. From Windows PowerShell run

~~~powershell
git clone https://github.com/Dhrupad-05/Swiggy-builder.git
Set-Location Swiggy-builder
npm ci
npm start
~~~

On an existing clean clone use git pull --ff-only instead of cloning again. Open http://localhost:3100. No key is needed. Keep optional packages for Sharp and local English OCR. Stop with Ctrl+C. The first launch creates the database. Back up existing .data before upgrade.

For an isolated disposable demo set $env:CAMPUS_DB = ":memory:" before npm start. The server reads process environment variables. To load a copied .env file explicitly use node --env-file=.env server.js. The template contains no secrets. Set PORT only if necessary. OAuth callback and browser origin must use the same port.

The app uses a single process, local SQLite and browser map libraries. No paid provider, container network, Redis service or separate database is required. A container exposing a loopback-only pilot beyond the host is outside this deployment.
