let observer = null;
let currentUser = null;

export function observeSession(callback) {
  observer = callback;
  queueMicrotask(() => callback(currentUser));
  return () => { if (observer === callback) observer = null; };
}

export async function login(email) {
  currentUser = { uid: "e2e-user", email };
  observer?.(currentUser);
  return { user: currentUser };
}

export async function logout() {
  currentUser = null;
  observer?.(null);
}
