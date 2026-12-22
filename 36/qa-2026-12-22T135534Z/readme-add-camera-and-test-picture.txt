2026-12-22 13:54:54,826 receiver ready ftp=127.0.0.1:2121 http=127.0.0.1:8080
$ curl -T test.jpg --user "cam-1:$PASSWORD" ftp://127.0.0.1:2121/  -> exit 0
  > EPSV
  < 229 Entering extended passive mode (|||50045|).
  > STOR test.jpg
  < 226 Transfer complete.
 newest: {"camera": "cam-1", "picture": {"id": "6e55a92952e43775828ebf0fbd1e1e5b", "receivedAt": "2026-12-22T13:54:54.858Z"}}
$ curl -T test.jpg --user "cam-2:$PASSWORD" ftp://127.0.0.1:2121/  -> exit 0
  > EPSV
  < 229 Entering extended passive mode (|||50072|).
  > STOR test.jpg
  < 226 Transfer complete.
 newest: {"camera": "cam-2", "picture": {"id": "3a65970d2c3038f5afbc6d15f4eeb1ac", "receivedAt": "2026-12-22T13:54:54.875Z"}}
data folder (from where the receiver was started): ['pictures', 'pictures.db']
