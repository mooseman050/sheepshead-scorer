// The group's name, with a PRACTICE tag on practice groups, so they're never confused (SPEC 5.13).

interface Props {
  name: string
  practice: boolean
}

export function GroupBadge({ name, practice }: Props) {
  return (
    <span className={`group-badge${practice ? ' practice' : ''}`}>
      {practice && <span className="practice-tag">PRACTICE</span>}
      <span className="group-badge-name">{name}</span>
    </span>
  )
}
