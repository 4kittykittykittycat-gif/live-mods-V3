"""FIRST-LAST ranks of the corpus as a JSON list of shard starts, 25 mods each. Nothing for an empty request."""
import json
import sys

text = sys.argv[1].strip()
if text:
    first, last = (int(x) for x in text.split("-"))
    print(json.dumps(list(range(first, last + 1, 25))))
else:
    print("[]")
