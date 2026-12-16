/**
 * Zod, configured for our Content Security Policy. Import `z` from here,
 * never from "zod" directly.
 *
 * Zod 4 probes `new Function` to enable a JIT fast path. The CSP has no
 * `'unsafe-eval'`, so the probe fails — and Firefox reports that as a CSP
 * violation in the console even though Zod catches it. `jitless` skips the
 * probe. It must be set before any schema is created, hence this module.
 */
import { z } from "zod";

z.config({ jitless: true });

export { z };
