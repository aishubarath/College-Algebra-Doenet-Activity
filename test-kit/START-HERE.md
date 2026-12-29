# Check your activities on your Windows computer

This kit types answers into an activity and shows which ones get credit. You ask GitHub Copilot in plain words, and Copilot runs the checks. The kit does not change your activities and does not grade students.

## Set up (once)

1. **Install Node.** Open https://nodejs.org/en/download. Skip the box with commands. Below it, at "Or get a prebuilt Node.js for Windows", select the green button **Windows Installer (.msi)**. Open the downloaded file and keep all the suggested settings.
   **If Windows asks for an administrator and you are not one,** cancel and do this instead:
   - On the same page select the green button **Standalone Binary (.zip)**. In your Downloads folder, right-click the file, choose **Extract All**, and extract it to a folder that you will keep, such as `C:\Users\YOURNAME\node`.
   - Open the extracted folder until you see `node.exe`. Click the address bar at the top and copy the address.
   - In the Start menu, type `environment variables` and open **Edit environment variables for your account**. In the upper list select **Path**, then **Edit**, **New**, paste the address, and select **OK** twice.
2. **Close VS Code completely and open it again,** so that it finds Node.
3. **Open your activities.** Choose **File > Open Folder** and pick the folder `College-Algebra-Doenet-Activity`. If VS Code asks whether you trust the folder, trust it.
4. **Test it.** Choose **Terminal > New Terminal**, paste this line and press Enter. It prints a version; it must start with v20 or a higher number.

   ```powershell
   node --version
   ```

## Each time

1. **Get the newest files.** Open **Source Control** (Ctrl+Shift+G). Select **Sync Changes** if you see it. Otherwise open the **...** menu (More Actions) and select **Pull**.
2. **Open Copilot Chat** with Ctrl+Alt+I, or with the **Toggle Chat** icon at the top.
3. **Choose the settings under the message box:** **Copilot** as the session target, **Agent** as the agent, and **Claude Sonnet** (the newest one listed) as the language model. If it is not listed, select the gear in that list and turn it on. A verified teacher's free Copilot Pro includes Sonnet. A Student plan chooses the model by itself; that works too.
4. **Paste a request.** When Copilot asks to run a command that starts with `node test-kit/doenet-test.mjs`, select **Allow Once**.

## Three requests to paste

> Check activity 1.7, Piecewise Functions, with the test kit. List any errors or warnings with line numbers, and all answers. Change nothing.

> In activity 1.7, test the answer rentalSecondRuleAnswer in versions 1, 2 and 3. Work out the right answer from the question first. Try equal forms and likely wrong answers. Show me the table. Change nothing.

> Test every typed answer in activity 1.6 in three versions. List only the entries whose credit looks wrong, with line number, version and entry. Do not change the file; tell me what you suggest.

You can also run the script yourself in the terminal:

```powershell
node test-kit/doenet-test.mjs try '01 - Functions/1.7 - Piecewise Functions/(ICW) - 01 - Piecewise Functions.doenet' rentalSecondRuleAnswer --right '11+5(t-4)' --wrong '5t' --versions '1'
```

## How to read the table

| Column | Meaning |
| --- | --- |
| version | which set of random numbers |
| entry | what was typed |
| read as | how the box understood it |
| expected | whether the entry should count, in the opinion of whoever wrote the test |
| credit | what the activity gave: 1 is full credit, 0 is none |
| result | **ok**, or **<<< CHECK** when expected and credit disagree |

A mark is a question, not a verdict: the activity may be wrong, or the expectation may be. **Confirm each finding by hand on the page** before you change anything.

## What it does not cover

How the page looks, colors, videos, using the mouse to drag, the keyboard, and phones. For graphs it can place the named points and submit, but it does not drag them.

About the engine and its license: see `ENGINE-NOTE.md`.
