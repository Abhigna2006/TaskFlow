# TaskFlow | Team scheduler

[Open the browser demo](https://abhigna-taskflow.suppleiguana8.chatgpt.site/)

## Try it
Open Timeline to see the 11-hour critical path. Preview the schedule and apply the proposed assignments. Finish the checkout fix and preview again to release regression testing. Look at Analytics to compare active hours. The public demo is a client-side simulation with eight samples. Refresh to reset it.

## Windows
For a GitHub clone or GitHub source ZIP, install JDK 21 and Maven 3.9, open the project folder in VS Code, and run these commands in PowerShell.

```powershell
mvn clean package
Copy-Item target/taskflow-1.0.0.jar taskflow.jar
.\Start-Windows.bat
```

If you already have the packaged ZIP with taskflow.jar, extract it and double-click Start-Windows.bat with Java 21 installed. Wait for Started TaskFlow and open http://127.0.0.1:4190 in Chrome. Leave the terminal open. The ready-to-run taskflow.jar uses local H2 storage in taskflow.mv.db. Stop with Ctrl+C. The Java board starts with one sample. Add another task that depends on it to test scheduling.

## Source and MySQL
Use JDK 21 and Maven 3.9. Run `mvn test` and `mvn spring-boot:run`. To rebuild the bundled executable, run `mvn package` and replace taskflow.jar with target/taskflow-1.0.0.jar. Git excludes binary and database files.

Alternatively, stop the local server, create a local .env containing DB_PASSWORD set to a private random alphanumeric value, and run `docker compose up --build`. Open the same address. This uses a separate MySQL 8.4 volume. Stop with `docker compose down`. This is a local single-workspace project without user authentication. Do not expose the Java service to the internet.

## API and algorithm
GET /api/tasks reads the board. POST /api/tasks accepts JSON commands. Use a real date and an existing task ID where relevant.

    {"action":"add","title":"Test mobile checkout","priority":1,"hours":3,"due":"2027-01-12","parents":[],"skill":"Backend"}
    {"action":"schedule","capacity":12}
    {"action":"finish","id":1}

Use edit with an id and the same fields as add. Delete with action delete and an id. Only queued tasks may be edited or deleted. Select any combination of prerequisites. Kahn’s topological sort rejects cycles before saving. Legacy single dependencies remain readable. Return an active item to the queue with action return and its id.

GET /api/preview?capacity=12 returns assignment proposals without writing. The dashboard posts that list as expected on schedule. The server rejects changes to the proposed assignments since preview. The per-person cap applies to active estimated hours and defaults to 12 in the UI. Lowering it leaves current assignments in place. Requeue work manually to release capacity.

## How decisions are made
A priority queue sorts eligible jobs by priority (1 first), earliest deadline, then ID. Each job goes to the least-loaded qualified teammate who can accept the full estimate. General tasks can go to anyone. Asha handles Frontend and Testing, Dev handles Backend and Testing, Noor handles Frontend and Backend. Jobs that cannot fit remain queued. This greedy heuristic does not guarantee an optimal schedule.

Graph validation uses O(V + E) time. Planning takes O(V log V + E + Vm) time for V tasks, E prerequisite edges and m teammates. The Timeline uses longest dependency paths through unfinished tasks. It assumes parallel capacity and eight hours per calendar day, including weekends. It flags risk under optimistic conditions, not a guaranteed delivery date.

Virtual threads serve requests. Synchronized transactional writes protect a single server instance. This project has no authentication or cross-server locks. Keep the database and local API private.

## Verification
Seven JUnit tests cover order, dependencies, cycles, skill eligibility, capacity and load. The running Java/H2 API was checked with six concurrent scheduling calls, an indirect cycle, two prerequisites, a reassignment and deletion. MySQL Compose has not been run here.
