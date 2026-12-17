// The branches chats kept: what each changed, and a way to bring it into the project.
import { useEffect, useState } from "react";
import {
  BranchService,
  type KeptBranch,
} from "../../bindings/github.com/omarbadran-dev/Doyen/studio/app";
import { useSettings } from "../settings";
import { Icon } from "../ui/icons";

export default function Kept({
  version,
  onChanged,
  onError,
}: {
  version: number;
  onChanged: () => void;
  onError: (error: unknown) => void;
}) {
  const { t } = useSettings();
  const [kept, setKept] = useState<KeptBranch[]>([]);
  const [said, setSaid] = useState("");

  const load = () =>
    BranchService.Kept().then((next) => setKept(next ?? []), onError);
  useEffect(() => {
    load();
  }, [version]);
  if (kept.length === 0) return null;

  const tidy = () =>
    BranchService.Tidy().then((gone) => {
      setSaid(t.kept.tidied(gone));
      onChanged();
    }, onError);

  return (
    <section className="kept arrive" aria-label={t.kept.title}>
      <div className="kept-bar">
        <h2>{t.kept.title}</h2>
        <span className="grow" />
        {said && (
          <span className="muted small" role="status">
            {said}
          </span>
        )}
        <button className="ghost" onClick={tidy}>
          <Icon name="refresh" />
          {t.kept.tidy}
        </button>
      </div>
      <p className="muted small">{t.kept.hint}</p>
      {kept.map((b) => (
        <Branch
          key={b.branch}
          branch={b}
          onChanged={onChanged}
          onError={onError}
        />
      ))}
    </section>
  );
}

function Branch({
  branch,
  onChanged,
  onError,
}: {
  branch: KeptBranch;
  onChanged: () => void;
  onError: (error: unknown) => void;
}) {
  const { t } = useSettings();
  const [patch, setPatch] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [dropping, setDropping] = useState(false);
  const [problem, setProblem] = useState("");
  const changes = branch.changes ?? [];
  // What was shown or picked belongs to the branch as it was.
  useEffect(() => {
    setPatch(null);
    setPicked([]);
  }, [branch.ahead, branch.loose]);
  const nothing = branch.ahead === 0 && branch.loose === 0;

  const [done, setDone] = useState("");
  const act = (call: () => Promise<unknown>, after = "") => {
    setProblem("");
    setDone("");
    // Read the branches again either way: a failed merge may still have committed loose work.
    call().then(
      () => {
        setDone(after);
        onChanged();
      },
      (e) => {
        setProblem(e instanceof Error ? e.message : String(e));
        onChanged();
      },
    );
  };
  const show = () =>
    patch === null
      ? BranchService.Diff(branch.branch).then(setPatch, onError)
      : setPatch(null);

  return (
    <div className="kept-branch">
      <div className="kept-head">
        <bdi className="path">{branch.branch}</bdi>
        <span className="muted small">
          {t.kept.summary(branch.ahead, branch.loose)}
        </span>
        {branch.open && <span className="chip static">{t.kept.open}</span>}
      </div>
      {changes.length > 0 && (
        <ul className="plain kept-files">
          {changes.map((c) => (
            <li key={c.file}>
              <label>
                <input
                  type="checkbox"
                  disabled={branch.open}
                  checked={picked.includes(c.file)}
                  onChange={(e) =>
                    setPicked((now) =>
                      e.target.checked
                        ? [...now, c.file]
                        : now.filter((f) => f !== c.file),
                    )
                  }
                />
                <bdi className="path">{c.file}</bdi>{" "}
                <span className="muted small">
                  {t.kept.status[c.status as keyof typeof t.kept.status] ??
                    c.status}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {branch.loose > 0 && <p className="muted small">{t.kept.looseHint}</p>}
      <div className="actions">
        <button className="ghost" onClick={show} disabled={nothing}>
          {patch === null ? t.kept.show : t.kept.hide}
        </button>
        <button
          className="secondary"
          disabled={branch.open || nothing}
          onClick={() =>
            act(() => BranchService.Bring(branch.branch), t.kept.brought)
          }
        >
          {t.kept.bring}
        </button>
        <button
          className="secondary"
          disabled={branch.open || picked.length === 0}
          onClick={() =>
            act(() => BranchService.Take(branch.branch, picked), t.kept.taken)
          }
        >
          {t.kept.take(picked.length)}
        </button>
        <button
          className="ghost"
          disabled={branch.open}
          onClick={() => setDropping(true)}
        >
          {t.kept.drop}
        </button>
      </div>
      {dropping && (
        <div className="paper-ask" role="alertdialog">
          <p className="small">
            {nothing ? t.kept.dropEmpty : t.kept.dropWork}
          </p>
          <div className="actions">
            <button className="ghost" onClick={() => setDropping(false)}>
              {t.kept.keep}
            </button>
            <button
              className="secondary"
              onClick={() => act(() => BranchService.Drop(branch.branch))}
            >
              {t.kept.dropYes}
            </button>
          </div>
        </div>
      )}
      {done && (
        <p className="small" role="status">
          {done}
        </p>
      )}
      {problem && (
        <p className="small error" role="alert">
          {problem}
        </p>
      )}
      {patch !== null && (
        <pre className="output kept-diff" dir="ltr">
          {patch || t.kept.noDiff}
        </pre>
      )}
    </div>
  );
}
