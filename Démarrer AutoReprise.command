#!/bin/bash
# Double-cliquez sur ce fichier pour lancer AutoReprise Pro
cd "$(dirname "$0")"
open http://localhost:3737
python3 server.py
