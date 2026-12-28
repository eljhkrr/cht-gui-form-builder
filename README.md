# CHT Form Builder

Make forms for the [Community Health Toolkit](https://communityhealthtoolkit.org) (CHT) without spreadsheets or code.
You write the questions, try the form on a phone preview, and download files that go straight into a CHT project.

![The question editor, with a phone preview beside it](docs/screenshot.png)

**[Open the form builder](https://eljhkrr.github.io/cht-gui-form-builder/)**. There is nothing to install and no account to make.

## Making a form

1. **About.** Name the form and say who it is for: a person, a place, or something else. You can limit it by sex and age.
2. **Questions.** Add questions and drag them into order. Use "Show this question only if…" for follow-up questions.
3. **Check and download.** Anything unfinished is listed in plain language, with a button that takes you to it.

You get one zip file. Send it to whoever manages your CHT project; the instructions are inside.
To change the form later, choose **Open a form file** and pick that zip.

Your forms are saved only in the browser you are using. Nothing is sent anywhere. Keep the zip as your safe copy.

### What you can use

- Yes/no, choose one, choose many, number, measurement, date, short and long text, phone number, photo, and messages
- Pages, required answers, number limits, and "not in the future" or "not in the past" dates
- The person's or place's name, and the person's age, inside a question, by writing `[name]` or `[age]`
- Several languages in one form
- A last page where the health worker checks their answers

## Running it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm install
npm run dev
```

`npm run build` makes a single file, `dist/index.html`, that is the whole app. Put it on any web server, or share the
file and open it by double-clicking. It works offline.

Every change to `main` that passes the checks is published to the link above. In a fork, first set
**Settings > Pages > Source** to **GitHub Actions**.

## Installing a form in CHT

The zip contains:

| File | What to do with it |
|---|---|
| `forms/app/<form>.xlsx` | Copy into your project. A standard CHT XLSForm |
| `forms/app/<form>.properties.json` | Copy into your project. Title, and who the form is shown for |
| `report-labels/messages-XX.properties` | **Add** the lines to your `translations/messages-XX.properties`. Do not replace the file |
| `HOW-TO-INSTALL.txt` | The same steps, for the person installing it |

Then, from the project folder:

```bash
cht --url=https://USERNAME:PASSWORD@YOUR-CHT-SERVER convert-app-forms upload-app-forms upload-custom-translations -- FORM_ID
```

Try new forms on a test server before health workers use them.

Good to know:

- Phone number checking needs CHT 4.11 or newer. The rest uses long-standing CHT features.
- Field names are created from your wording and **fixed at the first download**, so rewording a question later does not
  split your data. The form ID is fixed then too.
- Projects with their own contact types can set the type IDs in the About step.

## Limits

- It makes *app forms* (reports about people, places or activities). It does not make contact create/edit forms,
  tasks, targets, or SMS forms.
- It opens only forms made here. It cannot import other XLSForms, or read back changes made in Excel. It warns you if a
  file was changed in Excel.
- No repeated groups, custom calculations, or images inside questions yet. You can add these to the downloaded `.xlsx`,
  but then keep editing it in Excel.
- Built-in wording (Yes/No, error messages) comes in English, French, Spanish, Portuguese and Swahili. Have a fluent
  speaker check it. Other languages start from English, and you can type your own.
- The ready-made forms are examples, not clinical guidance.

## Development

| Command | What it does |
|---|---|
| `npm test` | Unit tests for the export, form rules and checks |
| `npm run test:cht` | Converts sample forms with the real [cht-conf](https://github.com/medic/cht-conf). Needs Python 3.10+ |
| `npm run build` | Type check and production build |

Where things are: `src/lib/model.ts` is the form's shape, `src/lib/export.ts` turns it into CHT files,
`src/lib/logic.ts` holds the rules shared by the export and the preview, and `src/components/` is the interface.

## License

[MIT](LICENSE)

This is an independent project, not an official CHT product. cht-conf is used only as a separate tool in testing and is
not included in the app.
