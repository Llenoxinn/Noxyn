import { useSyncExternalStore } from 'react'
import { Link } from 'react-router'
import { useSlipHost } from '../components/ui/toastContext'
import { toManila } from '../lib/dates'
import { Sound, subscribeSound } from '../lib/sound'
import { PlusIcon, SearchIcon, SoundIcon, TabIcon } from '../nx/icons'
import type { TabId } from '../nx/icons'
import { Logo } from '../nx/Logo'
import { NAV, SUB } from './nav'
import { useDueCount } from './useDueCount'
import { useNow } from './useNow'

interface BarProps {
  place: TabId | undefined
  menuOpen: boolean
  onMenu: () => void
  onSearch: () => void
  onNewTask: () => void
}

export function Bar({ place, menuOpen, onMenu, onSearch, onNewTask }: BarProps) {
  const due = useDueCount()
  const day = toManila(useNow()).getDate()
  const slipHost = useSlipHost()
  const sound = useSyncExternalStore(subscribeSound, () => Sound.on)

  function toggleSound() {
    Sound.on = !Sound.on
    Sound.save()
    Sound.play('done')
  }

  return (
    <div className="bar">
      <button type="button" className="logo" aria-expanded={menuOpen} aria-controls="menu" aria-label="Noxyn menu" onClick={onMenu}>
        <Logo />
        <b>noxyn</b>
        <i className="cv" aria-hidden="true" />
      </button>
      <nav id="nav" aria-label="Main">
        {NAV.map(({ id, label, to }) => (
          <Link key={id} to={to} aria-current={place === id ? 'page' : undefined}>
            <TabIcon id={id} on={place === id} day={day} />
            <span>{label}</span>
            {id === 'study' && due > 0 && <em>{due}</em>}
          </Link>
        ))}
      </nav>
      <button type="button" className="ib" id="sndb" title={sound ? 'Sounds on' : 'Sounds off'} aria-label={sound ? 'Turn sounds off' : 'Turn sounds on'} onClick={toggleSound}>
        <SoundIcon on={sound} />
      </button>
      <button type="button" className="srch" aria-label="Search" onClick={onSearch}>
        <SearchIcon />
        <span>Search</span>
        <kbd>Ctrl K</kbd>
      </button>
      <button type="button" className="add" aria-label="New task" onClick={onNewTask}>
        <PlusIcon />
        <span>New task</span>
      </button>
      <div id="toast" role="status" ref={slipHost} />
    </div>
  )
}

export function SectionTabs({ place, route }: { place: TabId | undefined; route: string }) {
  const due = useDueCount()
  const tabs = place ? SUB[place] : undefined
  return (
    <nav id="sub" aria-label="Section" hidden={!tabs}>
      {tabs?.map((tab) => (
        <Link key={tab.id} to={tab.to} aria-current={route === tab.id ? 'page' : undefined}>
          {tab.label}
          {tab.id === 'review' && due > 0 && <small>{due}</small>}
        </Link>
      ))}
    </nav>
  )
}
