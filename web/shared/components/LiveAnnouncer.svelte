<script>
  import { onMount } from "svelte";
  import { subscribeAnnouncements } from "../lib/clipboard.js";

  let politeMsg = $state("");
  let assertiveMsg = $state("");

  onMount(() => {
    let politeTimer = null;
    let assertiveTimer = null;
    const unsub = subscribeAnnouncements(({ message, politeness }) => {
      if (politeness === "assertive") {
        assertiveMsg = "";
        clearTimeout(assertiveTimer);
        assertiveTimer = setTimeout(() => {
          assertiveMsg = message;
        }, 20);
      } else {
        politeMsg = "";
        clearTimeout(politeTimer);
        politeTimer = setTimeout(() => {
          politeMsg = message;
        }, 20);
      }
    });
    return () => {
      clearTimeout(politeTimer);
      clearTimeout(assertiveTimer);
      unsub();
    };
  });
</script>

<div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{politeMsg}</div>
<div class="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{assertiveMsg}</div>
