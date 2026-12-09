const loginButton = document.getElementById("loginButton");
const downloadButton = document.getElementById("downloadButton");
const checkButton = document.getElementById("checkButton");
const statusText = document.getElementById("status");
document.getElementById("year").textContent = new Date().getFullYear();

function setStatus(message, kind = "") {
  statusText.textContent = message;
  statusText.className = `status ${kind}`;
}

async function refreshStatus() {
  try {
    const response = await fetch("/api/status", { credentials: "same-origin" });
    const data = await response.json();
    if (data.verified) {
      loginButton.classList.add("hidden");
      downloadButton.classList.remove("hidden");
      checkButton.classList.add("hidden");
      setStatus(`Subscription verified. Welcome${data.user?.name ? ", " + data.user.name : ""}! Your download is unlocked.`, "good");
    } else if (data.signedIn) {
      loginButton.classList.add("hidden");
      downloadButton.classList.add("hidden");
      checkButton.classList.remove("hidden");
      setStatus("You're signed in, but this account is not currently verified as subscribed. Subscribe to the channel, then check again.", "bad");
    } else {
      loginButton.classList.remove("hidden");
      downloadButton.classList.add("hidden");
      checkButton.classList.add("hidden");
      setStatus("Sign in with the Google account that subscribes to the channel.");
    }
  } catch {
    setStatus("Couldn't check your sign-in status. Refresh the page and try again.", "bad");
  }
}

checkButton.addEventListener("click", () => {
  // Re-run OAuth so Google supplies a fresh authorization code and subscription check.
  window.location.href = "/auth/google";
});

const params = new URLSearchParams(window.location.search);
if (params.get("verified") === "0") {
  setStatus("We couldn't find an active subscription on this Google account. Subscribe to the channel, then sign in again.", "bad");
} else if (params.get("error") === "verification") {
  setStatus("Verification couldn't be completed. Please try again. If this keeps happening, the site owner needs to check Google API setup.", "bad");
} else if (params.get("login") === "cancelled") {
  setStatus("Google sign-in was cancelled. You can try again whenever you're ready.");
}
refreshStatus();
