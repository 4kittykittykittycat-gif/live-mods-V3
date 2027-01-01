#!/bin/bash
# seal.sh OUT PATH...   Packs paths into OUT.tgz.enc with a fresh key that only the holder of seal.pub.pem's private
# half can read (OUT.key.enc). Builds contain Mojang's game, and artifacts of a public repository are public.
# Open:  openssl pkeyutl -decrypt -inkey PRIVATE -pkeyopt rsa_padding_mode:oaep -in OUT.key.enc -out key
#        openssl enc -d -aes-256-ctr -pbkdf2 -pass file:key -in OUT.tgz.enc | tar xz
set -euo pipefail
out=$1; shift
key=$(mktemp); trap 'rm -f "$key"' EXIT
openssl rand -hex 32 > "$key"
tar -c "$@" | gzip -6 | openssl enc -aes-256-ctr -pbkdf2 -pass "file:$key" -out "$out.tgz.enc"
openssl pkeyutl -encrypt -pubin -inkey "$(dirname "$0")/seal.pub.pem" -pkeyopt rsa_padding_mode:oaep -in "$key" -out "$out.key.enc"
ls -la "$out".*
