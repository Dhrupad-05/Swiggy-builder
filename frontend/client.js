let identity;
export async function api(op, data) {
  const file = data instanceof File;
  const result = await fetch("/campus/" + op, {
    method: data ? "POST" : "GET",
    headers: data
      ? {
          ...(identity ? { "X-Campus-User": identity } : {}),
          "Content-Type": file ? data.type : "application/json",
        }
      : {},
    body: file ? data : JSON.stringify(data),
    signal: AbortSignal.timeout(file ? 90000 : 30000),
  });
  const payload = await result.json();
  if (!result.ok) throw Error(payload.error || "Request failed.");
  if (op === "me") identity = payload.name;
  return payload;
}
export const weekday = (date) =>
  ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
    new Date(date + "T00:00:00Z").getUTCDay()
  ];
export function notice(message) {
  const target = document.querySelector("dialog[open]") || document.body;
  const el = document.createElement("aside");
  el.className = "notice";
  el.setAttribute("role", "alert");
  el.textContent = message;
  target.append(el);
  setTimeout(() => el.remove(), 5000);
}
export function authentication(esc, name, register) {
  if (name)
    return (
      "<h2>" +
      esc(name) +
      '</h2><p>Your menus and demo orders are stored in the campus database on this server.</p><button data-do="logout">Sign out</button>'
    );
  return `<h2>${register ? "Join Campus" : "Welcome back"}</h2>
 <p>Keep your menu contributions and demo orders across visits. This account is separate from Swiggy.</p>
 <form id="login"><label>Username<input required name="name" pattern="[A-Za-z0-9_]{3,30}" autocomplete="username" placeholder="3–30 letters, digits or underscores"></label>
 <label>Password<input name="password" type="password" required minlength="12" maxlength="128" placeholder="At least 12 characters" autocomplete="${register ? "new" : "current"}-password"></label>
 <p><button class="primary">${register ? "Create account" : "Sign in"}</button></p>
 <small>Use a unique password. No email recovery in this local pilot.</small>
 </form><hr><button data-do="${register ? "account" : "register"}">${register ? "Already registered? Sign in" : "Create a campus account"}</button>`;
}
