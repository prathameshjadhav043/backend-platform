# API Examples

Base URL examples assume Nginx on port 80 locally, or the API directly on 3000.
Adjust host and prefix (`api/v1`) to match your environment.

```bash
export BASE_URL="http://localhost/api/v1"
# Direct to Nest (bypass Nginx):
# export BASE_URL="http://localhost:3000/api/v1"
```

## Register

```bash
curl -sS -X POST "$BASE_URL/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane@example.com",
    "password": "Str0ngP@ssw0rd!",
    "firstName": "Jane",
    "lastName": "Doe"
  }'
```

## Login

```bash
curl -sS -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{
    "email": "jane@example.com",
    "password": "Str0ngP@ssw0rd!"
  }'
```

Save the access token from the response (or cookie) for authenticated calls:

```bash
export ACCESS_TOKEN="<access_token_from_login>"
export REFRESH_TOKEN="<refresh_token_from_login>"
```

## Refresh

```bash
curl -sS -X POST "$BASE_URL/auth/refresh" \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d "{
    \"refreshToken\": \"$REFRESH_TOKEN\"
  }"
```

## Profile (current user)

```bash
curl -sS -X GET "$BASE_URL/users/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Accept: application/json"
```

Update profile (example):

```bash
curl -sS -X PATCH "$BASE_URL/users/me" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Janet",
    "lastName": "Doe"
  }'
```

## Upload

Multipart upload (field name may be `file` depending on the uploads module):

```bash
curl -sS -X POST "$BASE_URL/uploads" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -F "file=@./avatar.png" \
  -F "type=IMAGE"
```

Presigned / initiate upload flow (if enabled):

```bash
curl -sS -X POST "$BASE_URL/uploads/presign" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "avatar.png",
    "contentType": "image/png",
    "type": "IMAGE"
  }'
```

## Docs & health

```bash
# Swagger UI (when SWAGGER_ENABLED=true)
open "http://localhost/docs"

curl -sS "http://localhost/health"
```

## Notes

- Prefer HTTPS in production; set `COOKIE_SECURE=true` for cookie-based auth.
- Max body size at Nginx is **50m** (`client_max_body_size`); align with `UPLOAD_MAX_SIZE_MB`.
- Rate limiting may return `429` — retry with backoff.
