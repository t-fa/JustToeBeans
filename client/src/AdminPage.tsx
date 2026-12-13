import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  approveImage,
  checkAdmin,
  fetchPending,
  rejectImage,
  UnauthorizedError,
  type PendingImage,
} from "./api";
import { useAnnouncer } from "./useAnnouncer";

// Kept for this browser tab only, so closing the tab signs you out.
const TOKEN_KEY = "jtb-admin-token";

/** The review queue: approve or reject uploads before they go public. */
export function AdminPage() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [signInError, setSignInError] = useState<string | null>(null);

  const signOut = useCallback((reason?: string) => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setSignInError(reason ?? null);
  }, []);

  if (!token) {
    return (
      <SignIn
        error={signInError}
        onSignedIn={(t) => {
          sessionStorage.setItem(TOKEN_KEY, t);
          setToken(t);
          setSignInError(null);
        }}
      />
    );
  }
  return <ReviewQueue token={token} onSignOut={signOut} />;
}

function SignIn({ error, onSignedIn }: { error: string | null; onSignedIn: (token: string) => void }) {
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState(error);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const candidate = value.trim();
    if (!candidate) return;
    setChecking(true);
    setMessage(null);
    try {
      await checkAdmin(candidate);
      onSignedIn(candidate);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="admin">
      <h2>Review queue</h2>
      <form className="admin-signin" onSubmit={submit}>
        <label htmlFor="admin-token">Admin password</label>
        <input
          id="admin-token"
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
        />
        <button type="submit" className="primary" disabled={checking || !value.trim()}>
          {checking ? "Checking…" : "Sign in"}
        </button>
        {message && (
          <p className="form-error" role="alert">
            {message}
          </p>
        )}
      </form>
    </section>
  );
}

type QueueState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; images: PendingImage[] };

function ReviewQueue({ token, onSignOut }: { token: string; onSignOut: (reason?: string) => void }) {
  const [state, setState] = useState<QueueState>({ status: "loading" });
  const { announce, liveRegion } = useAnnouncer();

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof UnauthorizedError) {
        onSignOut("That password is no longer valid. Please sign in again.");
        return null;
      }
      return err instanceof Error ? err.message : String(err);
    },
    [onSignOut],
  );

  const load = useCallback(() => {
    setState({ status: "loading" });
    fetchPending(token).then(
      (images) => setState({ status: "ready", images }),
      (err: unknown) => {
        const message = handleError(err);
        if (message) setState({ status: "error", message });
      },
    );
  }, [token, handleError]);

  useEffect(load, [load]);

  const remove = (id: string) =>
    setState((s) => (s.status === "ready" ? { ...s, images: s.images.filter((i) => i.id !== id) } : s));

  return (
    <section className="admin">
      <div className="admin-bar">
        <h2>
          Review queue
          {state.status === "ready" && <span className="count"> ({state.images.length})</span>}
        </h2>
        <button type="button" className="secondary" onClick={load}>
          Refresh
        </button>
        <button type="button" className="link-button" onClick={() => onSignOut()}>
          Sign out
        </button>
      </div>

      {state.status === "loading" && <p className="status">Loading…</p>}
      {state.status === "error" && <p className="status error">Couldn't load the queue: {state.message}</p>}
      {state.status === "ready" && state.images.length === 0 && (
        <p className="status">Nothing waiting for review. 🐾</p>
      )}
      {state.status === "ready" && state.images.length > 0 && (
        <ul className="review-list">
          {state.images.map((image) => (
            <ReviewCard
              key={image.id}
              image={image}
              onApprove={async () => {
                await approveImage(token, image.id);
                remove(image.id);
                announce("Approved. It's now on the front page.");
              }}
              onReject={async (reason) => {
                await rejectImage(token, image.id, reason);
                remove(image.id);
                announce("Rejected and deleted.");
              }}
              onError={handleError}
            />
          ))}
        </ul>
      )}
      {liveRegion}
    </section>
  );
}

interface CardProps {
  image: PendingImage;
  onApprove: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
  onError: (err: unknown) => string | null;
}

function ReviewCard({ image, onApprove, onReject, onError }: CardProps) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(onError(err));
      setBusy(false);
    }
  }

  const uploaded = new Date(image.createdAt).toLocaleString();

  return (
    <li className="review-card">
      <a href={image.url} target="_blank" rel="noreferrer" className="review-image">
        <img src={image.url} alt={image.alt} />
      </a>
      <div className="review-details">
        <p className="review-alt">{image.alt}</p>
        <p className="muted">
          Uploaded {uploaded} · {image.width}×{image.height}
        </p>

        {rejecting ? (
          <form
            className="reject-form"
            onSubmit={(e) => {
              e.preventDefault();
              void act(() => onReject(reason.trim()));
            }}
          >
            <label htmlFor={`reason-${image.id}`}>Reason (optional, kept on record)</label>
            <input
              id={`reason-${image.id}`}
              type="text"
              value={reason}
              maxLength={500}
              placeholder="e.g. Not toe beans"
              onChange={(e) => setReason(e.target.value)}
              autoFocus
            />
            <div className="dialog-actions">
              <button type="button" className="secondary" onClick={() => setRejecting(false)} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="danger" disabled={busy}>
                Reject and delete
              </button>
            </div>
          </form>
        ) : (
          <div className="dialog-actions">
            <button type="button" className="secondary" onClick={() => setRejecting(true)} disabled={busy}>
              Reject…
            </button>
            <button type="button" className="primary" onClick={() => void act(onApprove)} disabled={busy}>
              Approve
            </button>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}
