/** Catches a page that throws, inside the shell, so the bar and the walk stay usable. */
import { Component } from 'react'
import type { ReactNode } from 'react'
import { State } from '../nx/State'

export class PageGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  render() {
    if (!this.state.crashed) return this.props.children
    // Today is already the address when Today itself threw, so the link also has to draw the page again.
    return <State kind="crash" on={[() => window.location.reload(), () => this.setState({ crashed: false })]} />
  }
}
