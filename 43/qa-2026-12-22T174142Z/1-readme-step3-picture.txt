key: 64 chars <redacted>; cam-1 password: 16 chars <redacted>
$ curl --disable-epsv --no-ftp-skip-pasv-ip -T test.jpg --user cam-1 ftp://fjos.local/   (password typed at the prompt)
Enter host password for user 'cam-1':
< 331 Username ok, send password.
< 227 Entering passive mode (172,20,0,2,195,175).
* Connecting to 172.20.0.2 (172.20.0.2) port 50095
> STOR test.jpg
< 226 Transfer complete.
curl exit 0
$ curl -i -H "Authorization: Bearer <redacted>" https://fjos.local/cameras/cam-1/newest
HTTP/2 200 
content-type: application/json
date: Tue, 22 Dec 2026 17:37:30 GMT
server: Caddy
server: BaseHTTP/0.6 Python/3.12.3
content-length: 116

{"camera": "cam-1", "picture": {"id": "4cc58aaa2c6b23ce315b0a6b114be29b", "receivedAt": "2026-12-22T17:37:30.347Z"}}
$ cmp test.jpg back.jpg
identical
$ http:// with the key
HTTP/1.1 308 Permanent Redirect
Connection: close
Location: https://fjos.local/cameras/cam-1/newest
Server: Caddy
Date: Tue, 22 Dec 2026 17:37:30 GMT
Content-Length: 0

$ https without key
HTTP/2 401 
content-type: application/json
date: Tue, 22 Dec 2026 17:37:30 GMT
server: Caddy
server: BaseHTTP/0.6 Python/3.12.3
content-length: 33

{"error": "key missing or wrong"}
$ the app port 8080 from outside
curl: (28) Connection timed out after 5002 milliseconds
curl exit 28
$ cam-1 tries to list / fetch over FTP
curl: (19) RETR response: 550
curl exit 19
