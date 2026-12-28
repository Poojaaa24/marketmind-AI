import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// JSDOM does not implement window.scrollTo or URL.createObjectURL/revokeObjectURL.
if (typeof window !== 'undefined') {
  window.scrollTo = () => {}
  if (window.URL) {
    window.URL.createObjectURL = () => 'blob:mock-url'
    window.URL.revokeObjectURL = () => {}
  }
}
