export const formatDate = (time: number) => new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' })
