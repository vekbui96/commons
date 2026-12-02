import type { ArchitectureMap, DriftItem, MapNode } from "./map";
import { Item, JumpList } from "./Item";
import {
  ROLE_TEXT,
  TASK_GROUP_TITLE,
  actsOn,
  domIdOf,
  taskResult,
  taskSchedule,
  type RepoInfo,
  type TaskGroup,
} from "./sections";

interface Common {
  map: ArchitectureMap;
  drift: readonly DriftItem[];
  openIds: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onJump: (id: string) => void;
}

/** One card per repo: role, sync with main, where it deploys and what runs it. */
export function ReposSection({ repos, openIds, ...common }: Common & { repos: RepoInfo[] }) {
  if (repos.length === 0) return null;
  return (
    <section className="sm-frame" aria-labelledby="sm-repos" data-testid="sm-repos">
      <h2 id="sm-repos" className="sm-frame__title">
        Repos <span className="num sm-frame__host">{repos.length}</span>
      </h2>
      <p className="sm-frame__note">
        Where the running code comes from: source checkouts, the live copies they deploy to, and repos that
        are their own live directory.
      </p>
      <ul className="sm-items">
        {repos.map((repo) => {
          const { node } = repo;
          const domId = domIdOf(node);
          return (
            <Item
              key={node.id}
              {...common}
              node={node}
              zone="none"
              level={3}
              domId={domId}
              open={openIds.has(domId)}
              pill={repo.sync}
              extra={<RepoSummary repo={repo} onJump={common.onJump} />}
            />
          );
        })}
      </ul>
    </section>
  );
}

function RepoSummary({ repo, onJump }: { repo: RepoInfo; onJump: (id: string) => void }) {
  const { node } = repo;
  const branch = node.details.Branch;
  const head = node.details.Head;
  const visibility = node.details.Visibility;
  return (
    <>
      <p className="sm-item__where">
        <span className={`sm-role is-${repo.role}`}>{ROLE_TEXT[repo.role]}</span>
        {branch && (
          <>
            {" · "}
            <span className="num">
              {branch}
              {head ? ` @ ${head}` : ""}
            </span>
          </>
        )}
        {visibility && <> · {visibility}</>}
        {repo.dirty && <span className="sm-item__undoc">Uncommitted changes</span>}
      </p>
      {repo.headDrift && (
        <p className="sm-item__reason">
          Live is at <span className="num">{repo.headDrift.live}</span>, {repo.headDrift.sourceName} at{" "}
          <span className="num">{repo.headDrift.source}</span>.
        </p>
      )}
      <JumpList label="Live copy of" nodes={repo.copyOf.map((n) => ({ node: n }))} onJump={onJump} />
      <JumpList label="Deploys to" nodes={repo.deploysTo.map((n) => ({ node: n }))} onJump={onJump} />
      <JumpList label="Run by" nodes={repo.runBy.map((n) => ({ node: n }))} onJump={onJump} />
    </>
  );
}

/** Scheduled tasks, grouped: backups, hub, loops, AI runner, other. */
export function TasksSection({
  groups,
  openIds,
  ...common
}: Common & { groups: { group: TaskGroup; tasks: MapNode[] }[] }) {
  if (groups.length === 0) return null;
  const total = groups.reduce((sum, g) => sum + g.tasks.length, 0);
  return (
    <section className="sm-frame" aria-labelledby="sm-tasks" data-testid="sm-tasks">
      <h2 id="sm-tasks" className="sm-frame__title">
        Scheduled tasks <span className="num sm-frame__host">{total}</span>
      </h2>
      <p className="sm-frame__note">What runs on a schedule or at logon, and what each one acts on.</p>
      <div className="sm-groups">
        {groups.map(({ group, tasks }) => (
          <section key={group} className="sm-group" aria-labelledby={`sm-tasks-${group}`}>
            <h3 id={`sm-tasks-${group}`} className="sm-group__title">
              {TASK_GROUP_TITLE[group]} <span className="num sm-frame__host">{tasks.length}</span>
            </h3>
            <ul className="sm-items">
              {tasks.map((node) => {
                const domId = domIdOf(node);
                return (
                  <Item
                    key={node.id}
                    {...common}
                    node={node}
                    zone="none"
                    level={4}
                    domId={domId}
                    open={openIds.has(domId)}
                    pill={taskResult(node)}
                    extra={<TaskSummary map={common.map} node={node} onJump={common.onJump} />}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}

function TaskSummary({
  map,
  node,
  onJump,
}: {
  map: ArchitectureMap;
  node: MapNode;
  onJump: (id: string) => void;
}) {
  const schedule = taskSchedule(node);
  const d = node.details;
  const facts: [string, string | undefined][] = [
    ["Schedule", schedule],
    ["Runs as", [d.Logon, d["Run level"] ?? d.RunLevel, d.Account].filter(Boolean).join(" · ") || undefined],
    [
      "Last run",
      d["Last run"] ? `${d["Last run"]}${d["Last result"] ? `, ${d["Last result"]}` : ""}` : undefined,
    ],
    ["Next run", d["Next run"]],
  ];
  const shown = facts.filter((f): f is [string, string] => !!f[1]);
  return (
    <>
      {shown.length > 0 && (
        <dl className="sm-facts sm-facts--card">
          {shown.map(([key, value]) => (
            <div key={key} className="sm-facts__row">
              <dt>{key}</dt>
              <dd className="num">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <JumpList
        label="Acts on"
        nodes={actsOn(map, node.id).map(({ node: n, how }) => ({ node: n, how }))}
        onJump={onJump}
      />
    </>
  );
}
