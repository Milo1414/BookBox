import { navigate } from '../lib/routing'
import { IconChart, IconCompass, IconHeart, IconHome, IconLibrary } from './Icons'

interface MobileTabBarProps {
  current: 'home' | 'library' | 'wishlist' | 'discover' | 'profile' | 'journal' | 'other'
}

const tabs = [
  { id: 'home' as const, href: '/', label: 'Inicio', Icon: IconHome },
  { id: 'library' as const, href: '/biblioteca', label: 'Biblioteca', Icon: IconLibrary },
  { id: 'wishlist' as const, href: '/deseados', label: 'Deseados', Icon: IconHeart },
  { id: 'discover' as const, href: '/descubrir', label: 'Descubrir', Icon: IconCompass },
  { id: 'journal' as const, href: '/journal', label: 'Journal', Icon: IconChart },
]

export function MobileTabBar({ current }: MobileTabBarProps) {
  return (
    <nav className="tabbar" aria-label="Principal">
      {tabs.map((tab) => {
        const Icon = tab.Icon
        const active = current === tab.id
        return (
          <a
            key={tab.id}
            href={tab.href}
            className={`tabbar-item ${active ? 'is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={(event) => {
              event.preventDefault()
              navigate(tab.href)
            }}
          >
            <span className="tabbar-icon">
              <Icon className="icon" />
            </span>
            <span>{tab.label}</span>
          </a>
        )
      })}
    </nav>
  )
}
