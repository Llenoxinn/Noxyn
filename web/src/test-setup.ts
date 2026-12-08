import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Lazy routes and a loaded machine make the default 1 s findBy window flaky.
configure({ asyncUtilTimeout: 8000 })

afterEach(() => cleanup())
