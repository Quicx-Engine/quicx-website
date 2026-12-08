import Link from "next/link";
import { CodeBlock } from "@/components/site/docs/CodeBlock";
import { Callout } from "@/components/site/docs/Callout";
import {
  SectionHeaderFor,
  Prose,
  InlineCode,
  SubHeading,
  KeyList,
  Table,
} from "@/components/site/docs/_primitives";

const SRC = "https://github.com/anastassow/Quicx/tree/main/src/client";

export function CClientSection() {
  return (
    <section className="space-y-8">
      <SectionHeaderFor slug="c-client" />

      <Prose>
        <p>
          libquicx is the C client for Quicx: <InlineCode>quicx_client.h</InlineCode> and{" "}
          <InlineCode>quicx_client.c</InlineCode>, about 600 lines in{" "}
          <a href={SRC}>src/client</a> of the Quicx repository, MIT licensed. It needs only POSIX
          sockets and never calls <InlineCode>malloc</InlineCode>: a connection is a{" "}
          <InlineCode>quicx_client</InlineCode> struct that you own, on the stack or in a static.
          The same two files build for a robot&rsquo;s Linux board and for a server. Every call
          below is described in the header as well. It came with quicxd 2.2.0; the wire format is{" "}
          <Link href="/docs/binary-protocol">QXP</Link>, the same one the{" "}
          <Link href="/docs/java-client">Java client</Link> speaks.
        </p>
      </Prose>

      <SubHeading id="c-build">Add it to your build</SubHeading>

      <Prose>
        <p>Copy the two files into your project and compile them with it:</p>
      </Prose>

      <CodeBlock
        language="sh"
        code={`cc -std=c99 -O2 producer.c quicx_client.c -o producer`}
      />

      <Prose>
        <p>
          Or build the static library from the repository. <InlineCode>make examples</InlineCode>{" "}
          also builds the producer and worker in <InlineCode>examples/c</InlineCode>, and{" "}
          <InlineCode>make client-check</InlineCode> runs the client&rsquo;s 26 checks against a
          real daemon:
        </p>
      </Prose>

      <CodeBlock
        language="sh"
        code={`git clone https://github.com/anastassow/Quicx && cd Quicx
make libquicx                                   # build/libquicx.a
cc -std=c99 -Isrc app.c build/libquicx.a -o app  # #include "client/quicx_client.h"`}
      />

      <Prose>
        <p>
          A daemon built with <InlineCode>make MAX_PAYLOAD=N</InlineCode> takes bigger tasks; build
          the client with <InlineCode>-DQUICX_MAX_PAYLOAD=N</InlineCode> to match.
        </p>
      </Prose>

      <SubHeading id="c-producer">A producer</SubHeading>

      <Prose>
        <p>
          A producer connects, submits tasks with a value level from 0 to 15 and reads what
          happened to them. <InlineCode>quicx_submit</InlineCode> returns once the daemon has
          taken the task; the result comes later from <InlineCode>quicx_next_result</InlineCode>.
        </p>
      </Prose>

      <CodeBlock
        filename="producer.c"
        language="c"
        code={`#include <stdio.h>
#include "quicx_client.h"

int main(void) {
    quicx_client c;
    if (quicx_connect(&c, "127.0.0.1", QUICX_DEFAULT_PORT) != QUICX_OK) {
        fprintf(stderr, "quicxd is not running\\n");
        return 1;
    }

    const char frame[] = "/cam/0/000124.jpg";
    uint32_t id;
    int rc = quicx_submit(&c, 12, "frame", frame, sizeof(frame) - 1, &id);
    if (rc != QUICX_OK) {
        fprintf(stderr, "refused: %s\\n", quicx_strerror(rc));
        return 1;
    }
    printf("queued task %u\\n", id);

    quicx_result r;
    if (quicx_next_result(&c, &r, 5000) == QUICX_OK)
        printf("task %u %s %s\\n", r.task_id, r.done ? "DONE" : "FAILED", r.reason);

    quicx_close(&c);
    return 0;
}`}
      />

      <KeyList
        items={[
          {
            term: "quicx_connect(c, host, port)",
            def: <>Opens the connection. <InlineCode>QUICX_DEFAULT_PORT</InlineCode> is 16381. Answers are waited for at most 5 s.</>,
          },
          {
            term: "quicx_submit(c, level, type, payload, len, &id)",
            def: <>Sends the task and waits for its id. Level 8 (<InlineCode>QUICX_LEVEL_DEFAULT</InlineCode>) goes as a plain SUBMIT, any other as SUBMIT_VALUED; 15 (<InlineCode>QUICX_LEVEL_CRITICAL</InlineCode>) is never evicted. <InlineCode>QUICX_ERR_FULL</InlineCode> means the budget is full and no less valuable task could make room.</>,
          },
          {
            term: "quicx_next_result(c, &r, timeout_ms)",
            def: <>The next DONE or FAILED for a task of this connection. <InlineCode>r.reason</InlineCode> says why a task failed: <InlineCode>evicted</InlineCode>, <InlineCode>worker lost</InlineCode> or the worker&rsquo;s own reason. A timeout of 0 does not wait, -1 waits for ever.</>,
          },
          {
            term: "quicx_ping(c), quicx_get_stats(c, &s)",
            def: <>Checks that the daemon answers, and reads the counters <InlineCode>quicx status</InlineCode> shows: workers, waiting tasks, submitted, completed, failed and evicted tasks, and the memory in use.</>,
          },
          {
            term: "quicx_set_timeout(c, ms), quicx_close(c)",
            def: "How long submit, ping and stats wait for the daemon, and closing the connection.",
          },
        ]}
      />

      <SubHeading id="c-worker">A worker</SubHeading>

      <Prose>
        <p>
          The first <InlineCode>quicx_next_task</InlineCode> makes the connection a worker. The
          daemon sends it one task at a time, and the worker answers each one before it asks for
          the next.
        </p>
      </Prose>

      <CodeBlock
        filename="worker.c"
        language="c"
        code={`#include <stdio.h>
#include "quicx_client.h"

int main(void) {
    quicx_client w;
    if (quicx_connect(&w, "127.0.0.1", QUICX_DEFAULT_PORT) != QUICX_OK) return 1;

    quicx_task t;
    while (quicx_next_task(&w, &t, -1) == QUICX_OK) {
        printf("task %u (%s): %.*s\\n", t.id, t.type, (int)t.payload_len, (const char*)t.payload);
        quicx_done(&w, t.id);            /* or quicx_failed(&w, t.id, "why") */
    }
    quicx_close(&w);
    return 0;
}`}
      />

      <Prose>
        <p>
          <InlineCode>t.payload</InlineCode> points into the client&rsquo;s own buffer and is valid
          until the next call on that connection; copy it if the work outlives the task. With a
          daemon running, the two programs print:
        </p>
      </Prose>

      <CodeBlock
        language="text"
        code={`$ ./worker &
$ ./producer
queued task 1
task 1 (frame): /cam/0/000124.jpg
task 1 DONE`}
      />

      <SubHeading id="c-errors">Return codes</SubHeading>

      <Table
        headers={["code", "value", "meaning"]}
        rows={[
          ["QUICX_OK", "0", "Done."],
          ["QUICX_ERR_IO", "-1", "The connection is lost or a socket call failed. Later calls on it fail at once; connect again."],
          ["QUICX_ERR_TIMEOUT", "-2", "Nothing arrived in time. The connection is still fine, and a frame cut off by the timeout is finished by the next call."],
          ["QUICX_ERR_FULL", "-3", "The memory budget is full and the task was refused."],
          ["QUICX_ERR_TOO_BIG", "-4", "The type or payload is too long."],
          [
            "QUICX_ERR_REFUSED",
            "-5",
            <>The daemon answered ERROR; <InlineCode>c.error_code</InlineCode> and <InlineCode>c.error</InlineCode> say which.</>,
          ],
          ["QUICX_ERR_PROTOCOL", "-6", "The daemon sent something this call cannot use."],
          ["QUICX_ERR_ARG", "-7", "A bad argument, or a call that does not fit the connection, such as a submit on a worker."],
        ]}
      />

      <Prose>
        <p>
          <InlineCode>quicx_strerror(code)</InlineCode> gives a short text for each.
        </p>
      </Prose>

      <SubHeading id="c-threads">Threads and timeouts</SubHeading>

      <Prose>
        <p>
          A <InlineCode>quicx_client</InlineCode> belongs to one thread, and one connection is a
          producer or a worker, not both: give each thread its own. Results that arrive while a
          submit waits for its OK are kept in 32 slots (<InlineCode>QUICX_RESULT_SLOTS</InlineCode>
          ). A producer that wants every result reads them as it goes with a timeout of 0;
          otherwise the oldest are dropped and counted in{" "}
          <InlineCode>c.results_dropped</InlineCode>. A producer that does not need results, a
          camera for example, can leave them unread.
        </p>
      </Prose>

      <SubHeading id="c-delivery">Delivery and limits</SubHeading>

      <Prose>
        <p>
          Delivery is at-least-once: a worker holds its task until it answers, and if it
          disconnects first, the task goes to the next worker. A worker can therefore get a task
          another worker had started, so work that must not happen twice should check for that.
          After four lost workers the producer gets FAILED with the reason{" "}
          <InlineCode>worker lost</InlineCode>.
        </p>
        <p>
          A task type is at most 31 bytes. The whole SUBMIT body, a length byte, the type, the
          payload and for a level other than 8 one level byte, is at most 1,024 bytes (or{" "}
          <InlineCode>QUICX_MAX_PAYLOAD</InlineCode>), and a FAILED reason at most 63 bytes. Levels other than 8 need quicxd 2.1.0 or later, and delivery that survives a
          worker crash needs 2.2.0.
        </p>
      </Prose>

      <Callout variant="note" title="A whole robot on libquicx">
        <InlineCode>demo/board</InlineCode> in the repository is a rover&rsquo;s software written
        in C on this client, with MuJoCo as its hardware: two cameras feeding two detectors
        through one Quicx, and drive commands at level 15 through another. One detector crashes
        while it holds a frame, and the frame goes to the other.
      </Callout>
    </section>
  );
}
