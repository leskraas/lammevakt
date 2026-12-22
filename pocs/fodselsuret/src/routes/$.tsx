import { createFileRoute, redirect } from '@tanstack/react-router'

/** The app is one page: every other address leads to it. */
export const Route = createFileRoute('/$')({
  beforeLoad: () => {
    throw redirect({ to: '/' })
  },
})
