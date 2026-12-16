import Link from "next/link";
import PIcon from "@/components/PIcon";
import { ATT } from "@/lib/portal-text";
import { Back } from "./ui";

export const Head = ({ title, back, children }: { title: string; back?: string; children?: React.ReactNode }) => <header className="sa-hd">{back && <Back href={back} />}<h1>{title}</h1>{children}</header>;
export const Badge = ({ tone = "", children }: { tone?: string; children: React.ReactNode }) => <span className={`sa-bg ${tone}`}>{children}</span>;
export const KV = ({ rows }: { rows: [string, React.ReactNode][] }) => <dl className="sa-kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
export const Empty = ({ icon, title, text, children }: { icon: string; title: string; text: React.ReactNode; children?: React.ReactNode }) => (
  <div className="sa-emp"><div className="sa-ic"><PIcon name={icon} size={32} /></div><h2>{title}</h2><p className="mu">{text}</p>{children}</div>
);
export const Row = ({ href, icon, title, sub, children }: { href?: string; icon?: string; title: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) => {
  const c = <>{icon && <span className="sa-ic"><PIcon name={icon} /></span>}<span className="f"><b>{title}</b>{sub && <span className="sub">{sub}</span>}</span>{children}</>;
  return href ? <Link className="sa-li" href={href}>{c}</Link> : <div className="sa-li">{c}</div>;
};
export const Counts = ({ c }: { c: Record<string, number> }) => (
  <div className="sa-four">{["present", "half", "leave", "absent"].map((k) => <div key={k}><b>{c[k] || 0}</b><span><i className={k} />{ATT[k].label}</span></div>)}</div>
);
