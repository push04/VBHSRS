# Proposed nav link (not applied; needs approval per master prompt rule 2)

Add one line after the Depot Portal link in the header nav of `coach.html` (and the same `<a>` in `depot/*.html` / `index.html` buttons if wanted):

```diff
       <a href="depot/index.html">Depot Portal</a>
+      <a href="ecr/index.html">ECR-OPT</a>
```
In `index.html` (line ~1496) add next to the Depot Portal button:
```diff
       <a href="depot/index.html" class="btn" style="text-decoration:none;">Depot Portal</a>
+      <a href="ecr/index.html" class="btn" style="text-decoration:none;">ECR-OPT</a>
```
