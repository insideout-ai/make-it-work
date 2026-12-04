# Compiled verification fixture (WF-033)

Maven compiles both prepared tests even when `-Dtest=PriceCalculatorTest` selects
only one for execution. `DiscountService` is deliberately absent; the existing
price returns 99 while the requested behavior/test expects 100. These are
planned feature gaps, not production stubs. Neither test is removed or excluded.

The deterministic test checks this sequence in one disposable checkout:

1. Production compilation passes.
2. The selected price test cannot run because the unselected discount test
   references the absent `DiscountService`.
3. Adding the real discount implementation allows assertions to run, but price
   still fails (99 instead of 100). Compilation alone is insufficient.
4. Implementing price makes the identical selected command pass.
5. Both tests pass; neither test's bytes changed throughout.

Run with JDK 21 and Maven 3.9.9 (dependencies may need network on first use):

```sh
WF033_MAVEN=/path/to/apache-maven-3.9.9/bin/mvn \
WF033_MAVEN_REPO=/path/to/disposable/maven-cache \
WF033_EVIDENCE_DIR=/path/to/retained-evidence \
node --test evals/compilation-feasibility-fixtures.test.mjs
```

`JAVA_HOME` selects the JDK. The harness never installs tools. The compiled test
is explicitly skipped when `WF033_MAVEN` is absent; set `WF033_REQUIRE_MAVEN=1`
to make missing configuration an error (as CI does). Raw stdout/stderr, argv,
working directory and actual process status are retained when
`WF033_EVIDENCE_DIR` is supplied. Run directories are unique. Other fixture
checks require only Node and run regardless of Maven availability.

Maven Compiler 3.13.0, Surefire 3.5.2 and JUnit 4.13.2 are pinned in the POM.
This demonstrates one toolchain, not every Maven configuration or language.
The Node isolated-selection control must still execute its selected test when
an unselected test imports a missing future module.
