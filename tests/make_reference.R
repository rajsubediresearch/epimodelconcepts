# Runs the R code that the pages show and saves the numbers. Only needed after a change:
#   node tests/run.js --emit && Rscript tests/make_reference.R && node tests/run.js
# Needs jsonlite, deSolve, MASS.
cs <- jsonlite::fromJSON("tests/cases.json", simplifyDataFrame = FALSE); pdf(NULL)
out <- lapply(cs, function(k) { e <- new.env(parent = globalenv()); tryCatch({ utils::capture.output(suppressWarnings(eval(parse(text = k$code), e))); as.numeric(suppressWarnings(eval(parse(text = k$r), e))) }, error = function(err) { cat("ERROR in", k$name, ":", conditionMessage(err), "\n"); NULL }) })
names(out) <- vapply(cs, `[[`, "", "name"); jsonlite::write_json(out, "tests/reference.json", digits = 12); cat(length(out), "cases,", sum(lengths(out)), "numbers from", R.version.string, "\n")
