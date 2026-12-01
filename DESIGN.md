---
name: Sudu
description: "A warm, mobile-first meal planner and cash ledger for UiTM Shah Alam students."
colors:
  coral: "#ad4433"
  coral-dark: "#983728"
  coral-tint: "#f4d2c7"
  wash: "#e6af9f"
  paper: "#fff8ef"
  cream: "#fbefe3"
  peach: "#f9e3d2"
  ink: "#2e1d18"
  subtle: "#685047"
  rule: "#e3cbbc"
  white: "#ffffff"
  field-paper: "#fffdfa"
  field-border: "#cba998"
  selected-plan: "#fbe8db"
  logged: "#49613b"
typography:
  display:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "clamp(2.15rem, 8.3vw, 3.15rem)"
    fontWeight: 800
    lineHeight: 1.06
    letterSpacing: "-.035em"
  headline:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "clamp(1.23rem, 5.4vw, 1.8rem)"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-.035em"
  title:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "clamp(1.02rem, 4.3vw, 1.32rem)"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-.035em"
  body:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: ".82rem"
  label:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: ".76rem"
    fontWeight: 800
  button:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: ".85rem"
    fontWeight: 800
    lineHeight: 1.2
  field:
    fontFamily: "Manrope, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 650
rounded:
  nav-item: "8px"
  field: "9px"
  control: "10px"
  inset: "11px"
  surface: "14px"
  dialog: "17px"
  circle: "50%"
spacing:
  tight: "4px"
  inline: "6px"
  control-gap: "8px"
  row-gap: "10px"
  panel-gap: "12px"
  form-gap: "15px"
  section-gap: "24px"
  page-gutter: "clamp(15px, 4.5vw, 29px)"
components:
  button-primary:
    backgroundColor: "{colors.coral}"
    textColor: "{colors.white}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "8px 13px"
  button-primary-hover:
    backgroundColor: "{colors.coral-dark}"
  button-soft:
    backgroundColor: "{colors.peach}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "8px 13px"
  button-text:
    backgroundColor: "transparent"
    textColor: "{colors.coral-dark}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "8px 0"
  amount-input:
    backgroundColor: "{colors.field-paper}"
    textColor: "{colors.ink}"
    typography: "{typography.field}"
    rounded: "{rounded.field}"
    padding: "7px 9px"
  option-chip:
    backgroundColor: "transparent"
    rounded: "{rounded.control}"
    padding: "6px 10px"
  option-chip-selected:
    backgroundColor: "{colors.peach}"
  bottom-nav:
    backgroundColor: "{colors.paper}"
    typography: "{typography.label}"
    width: "min(100%, 620px)"
  budget:
    backgroundColor: "{colors.peach}"
    rounded: "{rounded.surface}"
    padding: "15px 11px 13px"
  meal-row:
    rounded: "{rounded.surface}"
    padding: "7px"
  plan-choice:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.surface}"
    padding: "12px"
  plan-choice-selected:
    backgroundColor: "{colors.selected-plan}"
---

# Design System: Sudu

## Overview

**Creative North Star: "A campus meal ledger"**

Sudu pairs close-up photos of familiar Malaysian dishes with a warm paper ledger for weekly meals and cash. Food photos show what a student might cook or buy. The figures, dividers, and labels make the week's costs quick to scan.

The line “Masak ke beli? Kira dulu.” captures the voice. Interface labels use English, and dish names retain their Malaysian names.

**Key Characteristics:**

- Warm paper, terracotta coral, and dark brown ink.
- A single Manrope family with tabular figures in the budget and plan comparisons.
- A phone-first column with persistent Week, Compare, and Shopping navigation.

## Colors

### Primary

- **Terracotta coral** fills primary actions, days and priorities in the selected state, and the spent portion of the budget bar.
- **Deep coral** marks focus, active navigation, text actions, and the cash still needed.
- **Coral tint** is the text selection fill. **Blush wash** frames the centered paper shell at wide viewport sizes.

### Secondary

- **Olive green** accompanies the check icon and “Logged” label for recorded meals.

### Neutral

- **Paper** anchors the app, navigation, and dialogs. **Cream** distinguishes quiet controls and placeholders. **Peach** groups the budget, secondary actions, selected option chips, and callouts. The selected plan uses a peach-tinted fill and a coral border.
- **Ink** carries headings and financial figures. **Subtle brown** carries dates, metadata, and empty-state copy. **Paper rules** separate adjacent rows, columns, and sections.
- **Field paper** and **field border** distinguish editable areas. **White** carries labels on filled coral controls.

## Typography

Use the bundled Manrope variable font with `system-ui, sans-serif` as fallback. Page and section headings use weight 800, tight tracking, and fluid sizing. Body text stays compact, with supporting details set in subtle brown.

- **Display** is for page titles such as “This week” and “Cook or buy?”
- **Headline** marks sections such as “Groceries to buy.” **Title** is the meal name in a row.
- **Body** supports ledger rows. **Label** covers compact bottom navigation. Buttons and fields have their own type roles.
- Use tabular figures for budget amounts, meal prices, and projected plan totals. Keep the amount and its unit together, including the “per portion” qualifier when relevant.

## Layout

Keep Week, Compare, and Shopping in one centered column, up to 620px wide, with a pinned three-item bottom bar. Use safe-area padding at the top and bottom and reserve room below scrolling content for the navigation. The layout accommodates viewports down to 280px.

Week places the budget above a seven-column day selector, followed by the selected day's meal rows. Compare puts priorities above radio-selectable plans, with price at the end of each heading row and up to two meal photos in the selected option. Shopping groups groceries and spending under separate section headings with amounts at the opposite edge of each row.

From 560px, expand the main top padding, food thumbnail area, and meal action spacing. At 370px and narrower, use 12px main gutters and tighter meal, budget, and catalogue spacing. Keep the same reading order and navigation in both layouts.

## Elevation & Depth

Use colored surfaces and fine rules to group the weekly budget, plans, shopping rows, and navigation. The native modal sheet adds a single shadow and a dimmed backdrop to distinguish an active form from the page behind it.

## Shapes

Use 14px corners for the budget and meal or plan containers, 10px for buttons and cropped photos, 9px for fields, and 17px for modal sheets. Standalone icon buttons are circular. Week arrows use the same 10px corners as the day cells. Ledger rows run edge to edge across the content column and end in a one-pixel rule.

## Components

### Buttons and option chips

Coral buttons carry actions such as “Log meal” or “Use this plan.” Peach buttons carry adjacent actions such as “Swap.” Deep coral text actions underline on hover. Give standard buttons and chips at least 44px of height. Use a visible 2px deep coral outline with a 3px offset for keyboard focus. Option chips have a fine outline, with a peach fill and coral border when selected. Selected day and priority controls use filled coral with white labels.

### Fields and sheets

Fields use a warm white fill, visible border, 45px minimum height, and 1rem input text. Use an adjacent RM prefix for money fields and pair it with a descriptive label. Sheets use sticky headers with an explicit close control.

### Bottom navigation

Show Week, Compare, and Shopping as three equal targets, each with an icon above a text label. Deep coral and a 3px coral underline mark the current page. Hover fills the target with cream. Use `aria-current="page"` for the active destination and `aria-pressed` for toggle buttons.

### Meals and plan choices

Use photos of the actual dishes where available. Crop to fill the thumbnail and clip to a 10px radius. Use the utensils icon on a warm surface when a photo is unavailable. Keep the dish name, Cook or Buy label, price, and relevant actions together. Plan choices show projected cash next to the plan title. The active choice also shows the estimated value of portions in a separate labelled line.

### Budget and shopping ledger

The peach budget strip groups Budget, Spent, and Still needed in three columns. The progress bar layers spent and projected cash and has an accompanying text summary for the amount left or over budget. In Shopping, use flat rows with the grocery or transaction description at the start and its quantity or amount at the end.

## Do's and Don'ts

- **Do** keep cash totals and estimated portion values visually distinct with clear labels.
- **Do** reserve meal imagery for food choices and keep the shopping ledger focused on names, quantities, and prices.
- **Do** pair active and logged colors with a line, text, icon, or semantic state.
- **Do** retain the user's reduced-motion preference in any added interactions.
