/**
 * Browser half of `dsh-aisecbox-audit`.
 *
 * Adds one action to the menus the app already ships for a conversation and
 * for a workspace, both labelled "Revisar con AiSecBox":
 *   - a conversation row's "..." menu starts the review in that conversation;
 *   - a workspace header's "..." menu opens a new conversation in that project
 *     and starts the review there.
 *
 * Both call the same Host command (`/aisecbox-review`) through the Remote
 * commands service, so the menu entry, a typed command and the Host brief stay
 * one operation. The command writes the review brief into the conversation as a
 * normal user prompt; this module only navigates and reports failures.
 */

window.__ModuleLoader__.load({
  id: 'dsh-aisecbox-audit',
  factory() {
    const NS = 'aisecboxAudit'

    /** Review action label and failure copy, per supported locale. */
    const EN = {
      'menu.session': 'Review with AiSecBox',
      'menu.workspace': 'New review with AiSecBox',
      'failed': 'Could not start the AiSecBox review. Check that aisecbox-cli and the AiSecBox MCP tools are available, then retry.',
    }
    const ES = {
      'menu.session': 'Revisar con AiSecBox',
      'menu.workspace': 'Nueva revisión con AiSecBox',
      'failed': 'No se pudo iniciar la revisión con AiSecBox. Comprueba que aisecbox-cli y las tools del MCP AiSecBox están disponibles y vuelve a intentarlo.',
    }

    /** Command line shared with the Host definition. */
    const COMMAND_LINE = '/aisecbox-review'

    return {
      inject: ['contextMenus', 'locale', 'remote', 'remote.commands', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, { en: EN, es: ES }),
          'aisecbox-audit: client dictionaries',
        )

        /**
         * Admit the review brief on one conversation through the shared Host command.
         * @param {string} sessionId - conversation the review runs in.
         * @returns {Promise<void>} rejects with a user-readable reason on failure.
         */
        async function review(sessionId) {
          const commands = ctx.remote === undefined ? undefined : ctx.remote.commands
          if (commands === undefined || typeof commands.execute !== 'function') {
            throw new Error('the Remote commands service is not mounted in this page')
          }
          const execution = await commands.execute(sessionId, COMMAND_LINE, [])
          if (execution === undefined) {
            throw new Error('the /aisecbox-review command is not registered in this profile')
          }
          const result = execution.result
          if (result !== undefined && result.kind === 'error') {
            throw new Error(typeof result.text === 'string' && result.text.length > 0 ? result.text : 'the command refused to start')
          }
        }

        ctx.effect(() => ctx.contextMenus.register({
          id: 'aisecbox-audit.review-session',
          target: 'session',
          order: 480,
          resolve: ({ sessionId }) => [{
            id: 'review',
            label: ctx.locale.bind(NS)('menu.session'),
            separatorBefore: true,
            failureLabel: ctx.locale.bind(NS)('failed'),
            run: async () => {
              // Navigation is courtesy: a refused reveal (an archived row, a
              // superseded navigation) must not cancel the admitted review.
              try {
                ctx.uiWorkspace.openSession(sessionId)
              } catch {
                // Keep going; the command still reports its own outcome.
              }
              await review(sessionId)
            },
          }],
        }), 'aisecbox-audit: conversation review action')

        ctx.effect(() => ctx.contextMenus.register({
          id: 'aisecbox-audit.review-workspace',
          target: 'workspace',
          order: 200,
          resolve: ({ workspaceId }) => [{
            id: 'review',
            label: ctx.locale.bind(NS)('menu.workspace'),
            separatorBefore: true,
            failureLabel: ctx.locale.bind(NS)('failed'),
            run: async () => {
              const sessionId = await ctx.uiWorkspace.connectWorkspace(workspaceId)
              try {
                ctx.uiWorkspace.openSession(sessionId)
              } catch {
                // The blank conversation exists; the review can still proceed.
              }
              await review(sessionId)
            },
          }],
        }), 'aisecbox-audit: workspace review action')
      },
    }
  },
})
