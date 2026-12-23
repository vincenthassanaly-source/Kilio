// Remplace `npm:web-push` dans les tests des Edge Functions (alias de
// vitest.config.mts) ; chaque test fournit son comportement avec vi.mock.
const webpush = {
  setVapidDetails: () => {},
  sendNotification: async (): Promise<void> => {
    throw new Error("web-push doit être simulé par le test");
  },
};
export default webpush;
