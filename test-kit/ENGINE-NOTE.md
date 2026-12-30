# About engine.tgz

`engine.tgz` is the part of Doenet that reads an activity and grades its answers, made to run without a browser (the package `@doenet/doenetml-headless`, version 0.7.27).

- **Unmodified build.** The files are exactly as built from Doenet's source. Files that are not needed to run it (source maps, type files, test pages, unused modules) were left out.
- **Source code:** https://github.com/Doenet/DoenetML/tree/4abb1359422d0531240688b4898d59831c3c19ee
- **License:** GNU Affero General Public License, version 3 or later. The full text is in `ENGINE-LICENSE.txt`. The other packages inside the archive keep their own licenses, which are included next to each one.
- **Your activities keep their own license.** Checking an activity with the engine does not change the license of the activity.

The script unpacks the archive on first use into a folder named `engine-` and a few letters, inside `test-kit`. Git ignores that folder. You can delete it at any time; the next run makes it again.
