/** A list of names and values. A missing value is a dash, never a zero. */
export function Facts({ rows }: { rows: [name: string, value: string | null][] }) {
  return (
    <dl className="facts">
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}
