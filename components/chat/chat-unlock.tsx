"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * Shown in a new session when the remembered API key is encrypted: the passphrase unlocks it for this tab. The
 * passphrase is checked by decrypting, so a wrong one is refused and nothing is stored.
 */
export function ChatUnlock({ onUnlock, onForget }: { onUnlock: (passphrase: string) => Promise<boolean>; onForget: () => void }) {
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!passphrase || busy) return;
        setBusy(true);
        setWrong(false);
        onUnlock(passphrase)
          .then((ok) => {
            if (!ok) setWrong(true);
          })
          .finally(() => setBusy(false));
      }}
    >
      <div>
        <label htmlFor="chat-unlock-passphrase" className="mb-1 block text-sm font-medium">
          Passphrase
        </label>
        <input
          id="chat-unlock-passphrase"
          type="password"
          autoComplete="current-password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
          className="min-h-11 w-full rounded-lg border border-input-strong bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      </div>
      {wrong && (
        <Alert tone="negative">
          That passphrase did not unlock the key. Try again, or forget the key and paste it again.
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" className="min-h-11 px-4" disabled={!passphrase || busy}>
          {busy ? <Spinner label="Unlocking" /> : "Unlock"}
        </Button>
        <Button type="button" variant="destructive" className="ml-auto min-h-11 px-4 text-danger-foreground" onClick={onForget}>
          Forget key
        </Button>
      </div>
    </form>
  );
}
