// Hosts and reverse proxies can replace API responses with HTML error pages.
export async function readAdminResponse(response: Response) {
  const body = await response.json().catch(() => null);
  if (body && typeof body === "object") return body;
  const status = response.status;
  const hint =
    status === 413
      ? "The server rejected the request size. Try a smaller file or check the proxy upload limit."
      : status === 401 || status === 403
        ? "Check your admin session and permissions."
        : status >= 500
          ? "The server is unavailable. Check whether the change was saved before retrying."
          : "Check that this admin address routes /api/ requests to the backend.";
  throw new Error(`Unexpected admin response (HTTP ${status}). ${hint}`);
}
