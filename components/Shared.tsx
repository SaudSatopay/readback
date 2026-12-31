import Link from 'next/link'
import { ViewTransition, type ReactNode } from 'react'

const SCENES = { read: 'read', open: 'open', back: 'back', proof: 'proof', home: 'home', default: 'none' }

/** A whole screen. Going to another one is a single camera move, described in app/motion.css. */
export const Scene = ({ children }: { children: ReactNode }) =>
  <ViewTransition name="scene" share={SCENES} default="none">{children}</ViewTransition>

/** The part below the top bar, which switches between the brief and the walk-through. */
export const Stage = ({ children }: { children: ReactNode }) =>
  <ViewTransition name="stage" share={{ closer: 'closer', away: 'away', default: 'none' }} default="none">{children}</ViewTransition>

/** Fetches the pictures of the next screen, so a move never starts on an empty scene. */
export const prefetch = (names: string[]) => names.forEach(n => { new Image().src = `/film/${n}` })

/** The client's message. It travels from the paste box, to the readers, into the phone. */
export const Travelling = ({ children }: { children: ReactNode }) =>
  <ViewTransition name="client-message" share="travel" update="glide" default="none">{children}</ViewTransition>

const SHOTS = { closer: 'zoom', away: 'zoom', next: 'dolly-next', prev: 'dolly-prev', end: 'dissolve', default: 'none' }

/** One evidence marker and its close-up. Opening the walk-through zooms from the first into the second. */
export const Shot = ({ children, on = true }: { children: ReactNode; on?: boolean }) =>
  on ? <ViewTransition name="shot" share={SHOTS} default="none">{children}</ViewTransition> : children

/** The dark side behind the words. It holds still while the pictures move underneath. */
export const Shade = () => <div className="walk-shade" aria-hidden />

/** The name in the corner. It glides between screens instead of blinking. */
export const Logo = ({ home }: { home?: boolean }) => (
  <ViewTransition name="logo" share="glide" default="none">
    {home ? <Link href="/" className="logo" transitionTypes={['home']}>Readback</Link> : <p className="logo">Readback</p>}
  </ViewTransition>
)
