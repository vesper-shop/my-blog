# blog.kawa.ee auth.md

For agents that read or manage articles on blog.kawa.ee.

## Without a credential

Every public article is open: `/llms.txt` lists them and `/articles/<id>.md` returns the Markdown.

## With a credential

The REST API (`/api/openapi.json`) and the MCP server (`/api/mcp`) need an access token.
Access is personal: only the site owner can approve it, and there is no sign-up for other people.
An agent acting for the owner obtains a token with OAuth 2.1:

1. Read `https://blog.kawa.ee/.well-known/oauth-protected-resource` to find the authorization server,
   `https://auth.yiming1234.cn/api/auth`. Its metadata is at
   `https://auth.yiming1234.cn/api/auth/.well-known/oauth-authorization-server`.
2. Register a client with the `registration_endpoint` (Dynamic Client Registration, no credential
   needed).
3. Run the authorization code flow with PKCE (`S256`), scope `openid profile`, and
   `resource=https://blog.kawa.ee`. The owner signs in and approves in a browser.
4. Send the access token as `Authorization: Bearer <token>`. MCP requires it on every request.

A `401` response means the token is missing, expired, or not the owner's. Revoke a token at the
`revocation_endpoint`.
