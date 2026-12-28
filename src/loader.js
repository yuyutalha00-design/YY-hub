const publicUrl = () =>
  process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : null;

// Les deux lignes que le client copie dans son exécuteur : la clé puis le script.
// Le PvP garde l'adresse d'origine : les scripts déjà distribués continuent de marcher.
const snippet = (key, product = 'pvp', url = publicUrl()) =>
  `script_key="${key}"\nloadstring(game:HttpGet("${url}/loader${product === 'farm' ? '?script=farm' : ''}"))()`;

// Lua servi par /loader : envoie clé + HWID, exécute le script si la clé est acceptée.
const loaderLua = (url, product = 'pvp') => `local key = script_key or (getgenv and getgenv().script_key)
if not key then return warn("YY HUB : script_key manquante") end
local hwid = gethwid and gethwid() or game:GetService("RbxAnalyticsService"):GetClientId()
local http = game:GetService("HttpService")
local body = game:HttpGet("${url}/verify?key=" .. http:UrlEncode(key) .. "&hwid=" .. http:UrlEncode(hwid)${product === 'farm' ? ' .. "&script=farm"' : ''})
local run, err = loadstring(body)
if not run then return warn("YY HUB : " .. tostring(err)) end
return run()
`;

module.exports = { publicUrl, snippet, loaderLua };
