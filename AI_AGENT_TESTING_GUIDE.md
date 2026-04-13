# AI Agent — Full-Stack Project Testing Playbook

> **Version:** 2.0  
> **Role:** Senior QA / Test Automation Engineer (AI Agent)  
> **Last Updated:** March 2026  
> **Scope:** End-to-end testing strategy, execution plans, and CI/CD pipeline integration

---

## 1. Mission Statement

This document defines the complete testing strategy an AI agent should follow when validating **any** software project from code-level units to production-grade deployments. It is written from the perspective of an experienced tester who treats quality as a first-class citizen at every stage of the software delivery lifecycle.

---

## 2. Testing Philosophy

- **Shift Left:** Find defects as early as possible — in the IDE, not in production.
- **Test Pyramid Discipline:** Many fast unit tests at the base, fewer integration tests in the middle, minimal but critical E2E tests at the top.
- **Fail Fast, Fail Loud:** Every test failure should halt the pipeline stage and produce an actionable error message.
- **Determinism Over Coverage Numbers:** A 70% suite that is fully deterministic beats a 95% suite riddled with flakes.
- **Automate the Boring, Explore the Interesting:** Regressions belong in automation; creative edge-case hunting belongs in exploratory sessions.

---

## 3. Testing Layers — Detailed Breakdown

### 3.1 Static Analysis & Linting (Layer 0)

**Purpose:** Catch issues before a single test runs.

| Check | Tool Examples | Pass Criteria |
|---|---|---|
| Code formatting | Prettier, Black, gofmt | Zero formatting diff |
| Lint rules | ESLint, Pylint, Clippy | Zero errors, warnings below threshold |
| Type checking | TypeScript `tsc`, mypy, Pyright | Zero type errors |
| Secrets scanning | GitLeaks, TruffleHog | Zero detected secrets |
| Dependency audit | `npm audit`, `pip-audit`, Snyk | Zero critical/high vulnerabilities |
| License compliance | FOSSA, license-checker | All dependencies meet policy |

**Agent Action:** Run all static checks first. If any fail, stop and report — do not proceed to dynamic tests.

---

### 3.2 Unit Tests (Layer 1)

**Purpose:** Validate individual functions, methods, and classes in isolation.

**Principles:**
- Each test covers exactly **one behavior**.
- External dependencies (databases, APIs, filesystems) are **mocked or stubbed**.
- Execution time per test: target **< 50ms**.
- Naming convention: `test_<unit>_<scenario>_<expected_outcome>`.

**What to Test:**
- Pure business logic and calculations
- Input validation and boundary conditions
- Error handling paths (exceptions, error codes, fallback values)
- Data transformations and serializers
- Utility and helper functions
- State transitions in state machines

**What NOT to Test at This Layer:**
- Database queries (integration layer)
- HTTP endpoints (API layer)
- Third-party SDK behavior

**Coverage Targets:**

| Category | Minimum | Stretch Goal |
|---|---|---|
| Business logic | 90% | 95% |
| Utility modules | 85% | 90% |
| Data models | 80% | 90% |
| Overall project | 80% | 85% |

**Agent Commands:**
```bash
# JavaScript / TypeScript
npx jest --coverage --ci --forceExit

# Python
pytest tests/unit/ --cov=src --cov-report=term-missing --cov-fail-under=80

# Go
go test ./... -cover -coverprofile=coverage.out

# Java
mvn test -pl unit-tests jacoco:report
```

---

### 3.3 Integration Tests (Layer 2)

**Purpose:** Verify that modules, services, and external systems work correctly together.

**Sub-Categories:**

#### 3.3.1 Database Integration
- Schema migrations run cleanly (up and down)
- CRUD operations return expected data
- Transactions commit and rollback correctly
- Connection pooling behaves under load
- Indexes are used (explain plan checks)

#### 3.3.2 API Integration
- Request/response contract validation (schema-first via OpenAPI or GraphQL SDL)
- Authentication and authorization flows (valid token, expired token, missing token, wrong role)
- Rate limiting returns correct status codes
- Pagination, filtering, and sorting produce correct result sets
- Error responses match documented structure

#### 3.3.3 Message Queue / Event Integration
- Messages are published to the correct topic/queue
- Consumers process messages idempotently
- Dead-letter queues capture failures
- Message ordering guarantees hold

#### 3.3.4 Third-Party Service Integration
- API contracts with external providers (use contract tests or WireMock stubs)
- Retry and circuit-breaker behavior on failures
- Timeout handling

**Agent Commands:**
```bash
# Spin up dependencies
docker compose -f docker-compose.test.yml up -d --wait

# Run integration suite
pytest tests/integration/ -v --tb=short

# Tear down
docker compose -f docker-compose.test.yml down -v
```

---

### 3.4 End-to-End Tests (Layer 3)

**Purpose:** Simulate real user journeys through the full deployed system.

**Key Flows to Cover:**
- User registration → email verification → first login
- Core CRUD workflow (create, read, update, delete a primary resource)
- Payment or checkout flow (if applicable)
- Search and filter from input to displayed results
- Role-based access: admin vs. standard user vs. unauthenticated
- Error recovery: network failure mid-operation, session expiry

**Tooling Options:**

| Stack | Recommended Tool |
|---|---|
| Web UI | Playwright, Cypress |
| Mobile | Detox, Appium |
| API-only | Supertest, Postman/Newman, httpx |
| gRPC | grpcurl, ghz |

**Best Practices:**
- Use a **dedicated test environment** seeded with known data.
- Each test must **set up its own preconditions** and **clean up after itself**.
- Keep the E2E suite to **< 20 minutes** total — split into parallel shards if needed.
- Use **retry logic** (max 2 retries) for infrastructure flakiness, but log every retry for investigation.

**Agent Commands:**
```bash
# Playwright example
npx playwright test --project=chromium --reporter=html

# Cypress
npx cypress run --browser chrome --spec "cypress/e2e/**/*.cy.ts"

# API E2E via Newman
newman run collection.json -e environment.json --reporters cli,junit
```

---

### 3.5 Performance & Load Tests (Layer 4)

**Purpose:** Ensure the system meets latency, throughput, and resource-usage targets under expected and peak loads.

**Test Types:**

| Type | Description | When to Run |
|---|---|---|
| Baseline | Normal traffic for 5 min | Every release |
| Load | Expected peak for 15 min | Every release |
| Stress | 2× peak, ramp until failure | Weekly / pre-launch |
| Soak | Sustained moderate load for 2–4 hrs | Before major releases |
| Spike | Sudden burst from idle to 5× normal | Quarterly |

**Key Metrics to Capture:**
- p50, p95, p99 response latency
- Requests per second (RPS) at saturation
- Error rate under load (target: < 0.1%)
- CPU, memory, disk I/O, and network utilization
- Database connection pool usage
- Garbage collection pauses (JVM/Go/Node)

**Tooling:**
```bash
# k6 load test
k6 run --vus 100 --duration 5m tests/performance/load.js

# Locust
locust -f tests/performance/locustfile.py --headless -u 200 -r 20 --run-time 10m

# Apache Bench (quick smoke)
ab -n 1000 -c 50 https://staging.example.com/api/health
```

**Pass / Fail Criteria (Example):**

| Metric | Threshold |
|---|---|
| p95 latency | < 300ms |
| p99 latency | < 800ms |
| Error rate | < 0.1% |
| CPU peak | < 75% |
| Memory peak | < 80% |

---

### 3.6 Security Tests (Layer 5)

**Purpose:** Identify vulnerabilities before attackers do.

**Checklist:**

- [ ] OWASP Top 10 scan (ZAP, Burp Suite)
- [ ] SQL injection on all input fields and query parameters
- [ ] XSS (stored, reflected, DOM-based) on all user-facing outputs
- [ ] CSRF token validation on state-changing endpoints
- [ ] Authentication bypass attempts (token tampering, parameter manipulation)
- [ ] Authorization escalation (accessing resources of another user/role)
- [ ] Sensitive data exposure (check response headers, error messages, logs)
- [ ] Rate-limit enforcement on login, signup, password-reset endpoints
- [ ] TLS configuration (SSL Labs score A or above)
- [ ] CORS policy validation (no wildcard in production)
- [ ] Content-Security-Policy, X-Frame-Options, HSTS headers present
- [ ] Dependency CVEs (Snyk, Trivy on container images)

**Agent Commands:**
```bash
# OWASP ZAP baseline scan
docker run -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t https://staging.example.com -r zap-report.html

# Trivy container scan
trivy image --severity HIGH,CRITICAL myapp:latest

# Nuclei templates
nuclei -u https://staging.example.com -t cves/ -t misconfiguration/
```

---

### 3.7 Accessibility Tests (Layer 6)

**Purpose:** Ensure the application is usable by everyone, including people using assistive technologies.

**Standards:** WCAG 2.2 Level AA compliance.

**Checks:**
- Automated axe-core scan: zero critical/serious violations
- Keyboard navigation through all interactive elements
- Screen reader announcement order and content
- Color contrast ratios (minimum 4.5:1 for normal text)
- Focus management on modals, drawers, and dynamic content
- Proper ARIA labels and roles

**Agent Commands:**
```bash
# axe-core via Playwright
npx playwright test --project=accessibility

# Pa11y
pa11y https://staging.example.com --standard WCAG2AA --reporter cli
```

---

### 3.8 Chaos & Resilience Tests (Layer 7)

**Purpose:** Verify the system degrades gracefully under failure conditions.

**Scenarios:**
- Kill a random pod/container → service recovers within SLA
- Inject 500ms network latency → no cascading timeouts
- Fill disk to 95% → alerting fires, no data corruption
- Revoke database credentials → circuit breaker activates, clear error to user
- DNS resolution failure → retry with backoff, fallback if available

**Tooling:** Chaos Monkey, Litmus, Gremlin, Toxiproxy, `tc` (traffic control).

---

## 4. CI/CD Pipeline Definition

### 4.1 Pipeline Architecture

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌──────────────┐
│   COMMIT     │───▶│    BUILD     │───▶│    TEST      │───▶│   STAGE      │───▶│  PRODUCTION   │
│   & LINT     │    │   & SCAN     │    │   GATES      │    │   DEPLOY     │    │   RELEASE     │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘    └──────────────┘
     │                   │                   │                   │                    │
  - format            - compile           - unit              - deploy to          - canary 10%
  - lint              - build image       - integration         staging            - smoke test
  - type check        - dep audit         - E2E              - E2E on staging     - promote 50%
  - secrets scan      - SBOM generate     - perf baseline    - perf load test     - promote 100%
  - commit lint       - trivy scan        - security scan    - security scan      - tag release
                                          - a11y scan        - manual gate        - notify
```

### 4.2 Stage Details

#### Stage 1 — Commit & Lint (runs on every push, < 2 min)
```yaml
commit-lint:
  runs-on: ubuntu-latest
  steps:
    - checkout
    - install dependencies (cached)
    - run formatter check
    - run linter
    - run type checker
    - run secrets scanner
    - run commit message linter (conventional commits)
  fail-fast: true
```

#### Stage 2 — Build & Scan (< 5 min)
```yaml
build:
  needs: commit-lint
  steps:
    - compile / transpile source
    - build container image (multi-stage, minimal base)
    - generate SBOM (Software Bill of Materials)
    - run Trivy / Grype on image
    - run dependency audit
    - push image to registry with commit SHA tag
  artifacts:
    - coverage thresholds config
    - built image reference
```

#### Stage 3 — Test Gates (< 15 min, parallelized)
```yaml
test-gates:
  needs: build
  parallel:
    unit-tests:
      steps:
        - run unit tests with coverage
        - fail if coverage < threshold
        - upload coverage report
    integration-tests:
      services: [postgres, redis, localstack]
      steps:
        - run migrations
        - seed test data
        - run integration suite
        - tear down
    e2e-tests:
      steps:
        - deploy to ephemeral environment
        - run Playwright / Cypress suite
        - capture screenshots on failure
        - destroy environment
    security-scan:
      steps:
        - OWASP ZAP baseline
        - Nuclei scan
    accessibility-scan:
      steps:
        - axe-core automated scan
        - pa11y check
    performance-baseline:
      steps:
        - run k6 baseline (30s, 10 VUs)
        - compare against stored baseline
        - fail if p95 regresses > 10%
```

#### Stage 4 — Staging Deploy (< 10 min)
```yaml
staging:
  needs: test-gates
  environment: staging
  steps:
    - deploy image to staging cluster
    - run database migrations
    - run smoke tests (health, critical path)
    - run full E2E suite against staging
    - run performance load test (5 min, 100 VUs)
    - run OWASP ZAP full scan
    - generate test summary report
    - require manual approval (for production)
```

#### Stage 5 — Production Release (canary strategy)
```yaml
production:
  needs: staging
  environment: production
  strategy: canary
  steps:
    - deploy canary (10% traffic)
    - monitor error rate, latency for 5 min
    - automated rollback if error rate > 0.5%
    - promote to 50% if healthy
    - monitor for 5 min
    - promote to 100%
    - run production smoke tests
    - tag release in Git
    - publish changelog
    - notify team (Slack / email)
  rollback:
    - automatic on metric threshold breach
    - manual trigger available
```

### 4.3 GitHub Actions — Full Reference Pipeline

```yaml
name: Full Test Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

env:
  NODE_VERSION: "20"
  PYTHON_VERSION: "3.12"
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  # ──────────────────────────────────────
  # STAGE 1: Commit & Lint
  # ──────────────────────────────────────
  lint:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"

      - run: npm ci --prefer-offline
      - run: npm run format:check
      - run: npm run lint
      - run: npm run typecheck
      - run: npx secretlint "**/*"

  # ──────────────────────────────────────
  # STAGE 2: Build & Security Scan
  # ──────────────────────────────────────
  build:
    needs: lint
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: read
      packages: write
      security-events: write
    outputs:
      image-tag: ${{ steps.meta.outputs.tags }}
    steps:
      - uses: actions/checkout@v4

      - name: Build container image
        id: build
        uses: docker/build-push-action@v5
        with:
          context: .
          push: true
          tags: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

      - name: Trivy vulnerability scan
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}
          severity: "CRITICAL,HIGH"
          exit-code: "1"

      - name: Dependency audit
        run: npm audit --audit-level=high

  # ──────────────────────────────────────
  # STAGE 3: Test Gates (parallel)
  # ──────────────────────────────────────
  unit-tests:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"
      - run: npm ci --prefer-offline
      - run: npm test -- --coverage --ci
      - name: Check coverage threshold
        run: |
          COVERAGE=$(cat coverage/coverage-summary.json | jq '.total.lines.pct')
          echo "Line coverage: $COVERAGE%"
          if (( $(echo "$COVERAGE < 80" | bc -l) )); then
            echo "Coverage below 80% threshold"
            exit 1
          fi
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: coverage-report
          path: coverage/

  integration-tests:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 15
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_DB: testdb
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
        ports: ["5432:5432"]
        options: >-
          --health-cmd="pg_isready"
          --health-interval=10s
          --health-timeout=5s
          --health-retries=5
      redis:
        image: redis:7
        ports: ["6379:6379"]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"
      - run: npm ci --prefer-offline
      - run: npm run db:migrate:test
        env:
          DATABASE_URL: postgresql://test:test@localhost:5432/testdb
      - run: npm run test:integration
        env:
          DATABASE_URL: postgresql://test:test@localhost:5432/testdb
          REDIS_URL: redis://localhost:6379

  e2e-tests:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"
      - run: npm ci --prefer-offline
      - name: Install Playwright browsers
        run: npx playwright install --with-deps chromium
      - name: Start application
        run: npm run start:test &
      - name: Wait for app
        run: npx wait-on http://localhost:3000 --timeout 30000
      - run: npx playwright test
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/

  security-scan:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - name: OWASP ZAP Baseline
        uses: zaproxy/action-baseline@v0.10.0
        with:
          target: "https://staging.example.com"
          fail_action: true

  performance-baseline:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - name: Install k6
        run: |
          sudo gpg -k
          sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
            --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D68
          echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" \
            | sudo tee /etc/apt/sources.list.d/k6.list
          sudo apt-get update && sudo apt-get install -y k6
      - name: Run baseline performance test
        run: k6 run tests/performance/baseline.js
      - uses: actions/upload-artifact@v4
        with:
          name: k6-results
          path: k6-results/

  # ──────────────────────────────────────
  # STAGE 4: Deploy to Staging
  # ──────────────────────────────────────
  deploy-staging:
    needs: [unit-tests, integration-tests, e2e-tests, security-scan, performance-baseline]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: staging
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to staging
        run: ./scripts/deploy.sh staging ${{ github.sha }}
      - name: Smoke test staging
        run: ./scripts/smoke-test.sh https://staging.example.com
      - name: Full E2E on staging
        run: npx playwright test --config=playwright.staging.config.ts

  # ──────────────────────────────────────
  # STAGE 5: Production (manual gate)
  # ──────────────────────────────────────
  deploy-production:
    needs: deploy-staging
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
      - name: Canary deploy (10%)
        run: ./scripts/deploy.sh production ${{ github.sha }} --canary 10
      - name: Monitor canary (5 min)
        run: ./scripts/monitor-canary.sh --duration 300 --error-threshold 0.5
      - name: Promote to 100%
        run: ./scripts/deploy.sh production ${{ github.sha }} --promote 100
      - name: Production smoke test
        run: ./scripts/smoke-test.sh https://www.example.com
      - name: Tag release
        run: |
          VERSION=$(cat package.json | jq -r '.version')
          git tag "v${VERSION}"
          git push origin "v${VERSION}"
```

---

## 5. Test Data Management

### 5.1 Strategies

| Strategy | Use Case | Tool Examples |
|---|---|---|
| Factories | Unit & integration tests | Faker, Factory Bot, Fishery |
| Fixtures | Stable reference data | JSON/YAML seed files |
| Snapshots | API contract validation | Jest snapshots, syrupy |
| Synthetic generation | Performance tests | k6 data generation, Mockaroo |
| Anonymized production clones | Staging realism | AWS RDS snapshot + masking |

### 5.2 Rules

- Never use real PII in any test environment.
- Each test must create its own data and clean up after itself.
- Shared test databases must use **transaction rollbacks** or **per-test schemas**.
- Seed scripts must be idempotent (safe to run repeatedly).

---

## 6. Test Reporting & Observability

### 6.1 Report Outputs

| Report | Format | Audience |
|---|---|---|
| Unit coverage | HTML + Cobertura XML | Developers, CI gate |
| Integration results | JUnit XML | CI dashboard |
| E2E results | HTML with screenshots | QA, Product |
| Performance | HTML + JSON metrics | Engineering, SRE |
| Security | HTML + SARIF | Security team, CI gate |
| Accessibility | HTML + CSV | Frontend, Product |

### 6.2 Dashboard Metrics

Track these in your observability platform (Grafana, Datadog, etc.):

- **Test pass rate** per suite per day (target: > 99%)
- **Flaky test count** (target: 0; quarantine and fix within 48 hrs)
- **Pipeline duration** per stage
- **Mean time to recovery (MTTR)** from a broken build
- **Coverage trend** over time (should never decrease)
- **Deployment frequency** and **change failure rate** (DORA metrics)

---

## 7. Flaky Test Protocol

Flaky tests erode trust. Follow this protocol strictly:

1. **Detection:** Any test that passes on retry is flagged as flaky.
2. **Quarantine:** Move the test to a `quarantine` tag/folder within 24 hours.
3. **Investigation:** Assign to the author or on-call engineer. Root-cause within 48 hours.
4. **Common Causes & Fixes:**
   - Timing dependency → use explicit waits or polling, never `sleep()`
   - Shared state → isolate test data per test
   - External service dependency → mock or use contract tests
   - Race condition → add synchronization or use deterministic ordering
5. **Resolution:** Fix, un-quarantine, and monitor for 5 consecutive green runs.
6. **Escalation:** If not resolved in 72 hours, escalate to tech lead.

---

## 8. Environment Matrix

| Environment | Purpose | Data | Refresh Cadence |
|---|---|---|---|
| Local | Developer testing | Factories / Docker | On demand |
| CI | Automated pipeline | Factories + fixtures | Per pipeline run |
| Staging | Pre-prod validation | Anonymized prod clone | Weekly |
| Production | Live users | Real data | N/A |

---

## 9. AI Agent — Execution Checklist

When the AI agent is asked to "test the project," it should execute the following steps in order. Each step must pass before proceeding.

```
[ ] 1. Discover project structure (language, framework, existing tests)
[ ] 2. Identify test runner and configuration files
[ ] 3. Install dependencies
[ ] 4. Run static analysis & linting
[ ] 5. Run existing unit tests — report coverage
[ ] 6. Identify untested code paths — generate missing unit tests
[ ] 7. Run integration tests (spin up services if needed)
[ ] 8. Run E2E tests (launch browser / API runner)
[ ] 9. Run a performance baseline (quick smoke: 10 VUs, 30 seconds)
[ ] 10. Run a security baseline scan
[ ] 11. Run accessibility scan (if web UI exists)
[ ] 12. Generate a consolidated test report
[ ] 13. Summarize findings: passed, failed, flaky, coverage, risks
[ ] 14. Recommend next actions ranked by risk and effort
```

---

## 10. Agent Decision Tree

```
START
  │
  ├─ Is there a test suite? ──── YES ─── Run it. Report results.
  │                                         │
  │                                    Coverage < 80%?
  │                                    ├── YES → Generate missing tests
  │                                    └── NO  → Proceed
  │
  ├─ NO test suite found ────── Identify framework
  │                                │
  │                           Configure test runner
  │                                │
  │                           Generate foundational tests
  │                                │
  │                           Run and validate
  │
  ├─ Is there a CI pipeline? ── YES ─── Audit it against this playbook
  │                              │         │
  │                              │    Missing stages? → Add them
  │                              │
  │                              └── NO ── Generate pipeline YAML
  │                                         (GitHub Actions / GitLab CI)
  │
  └─ Report final summary
```

---

## 11. Test Naming & Organization Conventions

### File Structure
```
tests/
├── unit/
│   ├── services/
│   │   ├── user-service.test.ts
│   │   └── payment-service.test.ts
│   └── utils/
│       └── validators.test.ts
├── integration/
│   ├── api/
│   │   ├── users.integration.test.ts
│   │   └── orders.integration.test.ts
│   └── db/
│       └── migrations.integration.test.ts
├── e2e/
│   ├── auth.e2e.test.ts
│   └── checkout.e2e.test.ts
├── performance/
│   ├── baseline.js
│   └── load.js
├── fixtures/
│   └── seed-data.json
└── helpers/
    ├── factories.ts
    └── test-utils.ts
```

### Naming Pattern
```
describe('<ModuleName>', () => {
  describe('<methodName>', () => {
    it('should <expected behavior> when <condition>', () => {
      // Arrange → Act → Assert
    });
  });
});
```

---

## 12. Rollback & Recovery Testing

Every deployment must have a verified rollback path.

**Pre-Release Checklist:**
- [ ] Database migration has a tested `down` migration
- [ ] Feature flags can disable new functionality without redeployment
- [ ] Previous container image is retained and deployable
- [ ] Rollback script has been tested in staging within the last sprint
- [ ] Data written by the new version is backward-compatible with the old version

**Rollback Drill:** Run a simulated rollback in staging at least once per release cycle.

---

## 13. Sign-Off Criteria

A release is approved when **all** of the following are true:

| Criterion | Requirement |
|---|---|
| Static analysis | Zero errors |
| Unit tests | 100% pass, coverage ≥ 80% |
| Integration tests | 100% pass |
| E2E tests | 100% pass (critical flows) |
| Performance | No p95 regression > 10% |
| Security | Zero critical/high findings |
| Accessibility | Zero critical/serious axe violations |
| Flaky tests | Zero in the active suite |
| Staging validation | Full E2E pass on staging |
| Rollback plan | Documented and tested |

---

## 14. Continuous Improvement

After every release cycle, the AI agent (or team) should:

1. Review flaky test trends and eliminate root causes.
2. Analyze test execution times and optimize the slowest 10%.
3. Check for coverage regressions and add tests for new code paths.
4. Update this playbook with lessons learned.
5. Rotate chaos engineering scenarios.
6. Benchmark pipeline duration and set targets for the next cycle.

---

> **Remember:** Quality is not a phase — it is a continuous, automated, relentless discipline woven into every commit, every build, and every deploy.
