// A service's mark on its profile. A company's logo shows only where its
// brand rules allow it (docs/design/studio-system-design.md); until that is
// checked for a service, it shows its initials on a colour of its own.
import { colourOf, initials } from '../services'

export function ServiceMark({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span className="service-mark" aria-hidden="true" style={{ width: size, height: size, background: colourOf(name), fontSize: size * 0.4 }}>
      {initials(name)}
    </span>
  )
}
