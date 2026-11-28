import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HeartHandshake, Share2, Copy, UserMinus } from "lucide-react";
import ProfileSection from "./ProfileSection";
import Modal from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { medicationService as svc } from "../../services/medicationService";

// Shown as "K7P 2QX" so it is easy to read out.
const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;

function expiryText(iso) {
  return new Date(iso).toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" });
}

function FamilySection({ elderId }) {
  const toast = useToast();
  const client = useQueryClient();
  const [invite, setInvite] = useState(null);
  const [removing, setRemoving] = useState(null);

  const { data } = useQuery({
    queryKey: ["family", elderId],
    queryFn: () => svc.family(elderId),
    enabled: Boolean(elderId),
  });
  const caregivers = data?.caregivers ?? [];

  const makeCode = useMutation({
    mutationFn: () => svc.createInvite(elderId),
    onSuccess: setInvite,
    onError: (e) => toast({ message: e.message, tone: "error" }),
  });

  const remove = useMutation({
    mutationFn: (caregiverId) => svc.removeCaregiver(elderId, caregiverId),
    onSuccess: () => {
      toast({ message: `${removing.displayName} can no longer see your medicines.`, tone: "success" });
      setRemoving(null);
      client.invalidateQueries({ queryKey: ["family", elderId] });
    },
    onError: (e) => toast({ message: e.message, tone: "error" }),
  });

  const share = async () => {
    const text = `Join me on MediOne so you can see how my medicines are going. My code is ${spaced(invite.code)} (works until ${expiryText(invite.expiresAt)}).`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "MediOne family code", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast({ message: "Copied. Paste it into a message.", tone: "success" });
    } catch {
      // the person closed the share sheet
    }
  };

  return (
    <ProfileSection
      icon={HeartHandshake}
      title="Family"
      description="Let a son, daughter or carer see your day: what you've taken, what's missed, and what's running low. They can't change your medicines."
    >
      {caregivers.length > 0 ? (
        <ul className="family-list">
          {caregivers.map((c) => (
            <li key={c.id}>
              <div>
                <strong>{c.displayName}</strong>
                <span className="muted-text">{c.email}</span>
              </div>
              <button className="small-button" onClick={() => setRemoving(c)}>
                <UserMinus size={16} /> Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted-text">No one is linked yet.</p>
      )}

      {invite ? (
        <div className="invite-box">
          <p>Give this code to your family member. They type it in MediOne under <strong>Family</strong>.</p>
          <p className="invite-code" aria-label={`Code ${invite.code.split("").join(" ")}`}>
            {spaced(invite.code)}
          </p>
          <p className="muted-text small">Works once, until {expiryText(invite.expiresAt)}.</p>
          <div className="form-actions">
            <button className="primary-button" onClick={share}>
              {navigator.share ? <Share2 size={18} /> : <Copy size={18} />} {navigator.share ? "Share" : "Copy message"}
            </button>
            <button className="secondary-button" onClick={() => setInvite(null)}>Done</button>
          </div>
        </div>
      ) : (
        <button className="secondary-button" onClick={() => makeCode.mutate()} disabled={makeCode.isPending}>
          <HeartHandshake size={18} /> {makeCode.isPending ? "Making a code…" : "Get a code for family"}
        </button>
      )}

      <Modal
        open={Boolean(removing)}
        title={`Remove ${removing?.displayName}?`}
        confirmLabel="Remove"
        tone="danger"
        busy={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => remove.mutate(removing.id)}
      >
        They will stop seeing your medicines straight away. You can link them again later with a new code.
      </Modal>
    </ProfileSection>
  );
}

export default FamilySection;
