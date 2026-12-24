import { createFileRoute } from '@tanstack/react-router'

/** One lambing's page. Drawn by `Lambings` from the list it already has, so opening it asks the server nothing. */
export const Route = createFileRoute('/_farm/fodsel/$id')({})
