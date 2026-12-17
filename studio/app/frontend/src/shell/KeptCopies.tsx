// Kept copies: when two computers changed the same part of a file, a sync
// keeps the other version beside it. Here the team compares them and keeps one.
import { useEffect, useState } from "react";
import { Events } from "@wailsio/runtime";
import {
  TeamService,
  type CopyCompare,
  type KeptCopy,
} from "../../bindings/github.com/omarbadran-dev/Doyen/studio/app";
import { useSettings } from "../settings";

export function KeptCopies(props: {
  project: string;
  onError: (error: unknown) => void;
}) {
  const { t } = useSettings();
  const [copies, setCopies] = useState<KeptCopy[]>([]);
  const [open, setOpen] = useState(""); // the copy being compared
  const [compare, setCompare] = useState<CopyCompare | null>(null);

  useEffect(() => {
    let wanted = true;
    const read = () =>
      TeamService.Copies().then(
        (list) => wanted && setCopies(list ?? []),
        console.error,
      );
    read();
    setOpen("");
    const off = Events.On("team:copies", read);
    return () => {
      wanted = false;
      off();
    };
  }, [props.project]);

  if (copies.length === 0) return null;

  async function show(copy: string) {
    if (open === copy) {
      setOpen("");
      return;
    }
    try {
      setCompare(await TeamService.CompareCopy(copy));
      setOpen(copy);
    } catch (error) {
      props.onError(error);
    }
  }

  async function keep(copy: string, useCopy: boolean) {
    try {
      await TeamService.KeepCopy(copy, useCopy);
    } catch (error) {
      props.onError(error);
    }
    setOpen("");
    setCopies((await TeamService.Copies()) ?? []);
  }

  return (
    <div className="team-copies">
      <h3>{t.team.copiesTitle}</h3>
      <p className="small muted">{t.team.copiesWhy}</p>
      {copies.map((k) => (
        <div key={k.copy} className="team-copy">
          <span className="small">
            <bdi dir="ltr">{k.original}</bdi>
            <span className="muted"> · {t.team.copyFrom(k.from)}</span>
          </span>
          <div className="team-row">
            <button
              className="secondary small"
              aria-expanded={open === k.copy}
              onClick={() => show(k.copy)}
            >
              {t.team.compare}
            </button>
            <button
              className="secondary small"
              onClick={() => keep(k.copy, false)}
            >
              {t.team.keepFile}
            </button>
            <button
              className="secondary small"
              onClick={() => keep(k.copy, true)}
            >
              {t.team.useCopy(k.from)}
            </button>
          </div>
          {open === k.copy &&
            compare &&
            (compare.text ? (
              <div className="team-compare">
                <div>
                  <h4 className="small muted">{t.team.thisFile}</h4>
                  <pre dir="auto">{compare.original}</pre>
                </div>
                <div>
                  <h4 className="small muted">{t.team.copyFrom(k.from)}</h4>
                  <pre dir="auto">{compare.copy}</pre>
                </div>
              </div>
            ) : (
              <p className="small muted">{t.team.notText}</p>
            ))}
        </div>
      ))}
    </div>
  );
}
