import { createFileRoute, redirect } from '@tanstack/react-router'

/** Every unknown address leads to the list. */
export const Route = createFileRoute('/$')({
  beforeLoad: () => {
    throw redirect({ to: '/' })
  },
})
