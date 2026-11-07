export function createProjectTransition() {
  let revision = 0
  return {
    begin() { revision++ },
    async applyWhenReady<T>(prepare: () => Promise<T>, apply: (value: T) => void) {
      const started = revision
      const value = await prepare()
      if (started !== revision) throw new Error('The project changed while checking the image. Choose the image again.')
      apply(value)
    },
  }
}
