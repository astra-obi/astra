---
title: Findings
description: What was found worth fixing in a building, and what it cost.
---

Findings shows the problems found in the building worth fixing, month by
month, and what they cost. Its home page lists them over a range of months,
costliest first; each finding has a page of its own. It has no sidebar.

Findings are kept in Novant, where inspectors report them; Findings only
shows them. It changes nothing in the building, or in the findings.

## Findings

An inspector, such as an analytics service, checks the building against its
rules. When a rule finds a problem, it reports a finding: one rule, over one
month, such as "Simultaneous heating and cooling" on AHU-1 in November. If
the same problem carries on into December, December has a finding of its
own for the same rule.

A finding has:

| Field          | What                                                     |
| -------------- | -------------------------------------------------------- |
| Title          | What was found, in a line                                |
| Details        | What was found, in full                                  |
| What to do     | How to fix it                                            |
| About          | The equipment, spaces, zones, and sources it is about    |
| Time active    | How long it was active in the month                      |
| Avoidable cost | What it cost in the month that need not have             |

An inspector may leave out any but the title. Findings are ranked by what
they cost; they have no severity. Months run in the project's time zone,
and costs are in the project's currency.

## Home

A picker at the top of the home page picks the months to show: This month,
Last month, or the last 3, 6, or 12 months, this month included. The range
picked is kept for the browser tab's session.

Three tiles total the months shown, each against the same number of months
just before:

| Tile           | Shows                                            |
| -------------- | ------------------------------------------------ |
| Avoidable cost | What the findings cost, summed                   |
| Time active    | How long they were active, summed                |
| Findings       | How many rules found something                   |

More than before shows in color; less does not.

Under them, a table lists a row per rule, its findings in the months shown
taken together: over six months, the same problem is up to six findings,
and one row, with what it cost in all.

| Column         | Shows                                                    |
| -------------- | -------------------------------------------------------- |
| Finding        | Its title, linking to its page, and a line of details    |
| Where          | The first 3 things it is about, and how many more        |
| Months         | Which months it was found, when more than one is shown   |
| Time active    | How long it was active, summed                           |
| Avoidable cost | What it cost, summed, with a bar against the costliest   |

Rows are costliest first; then the longest active; then by title. Where
names the equipment a finding is about; or, if none, its spaces, zones, or
sources.

## Finding page

Each finding's page starts with its month, its inspector, its title, where
it is, and what it cost and how long it was active.

Then come what was found and what to do, as the inspector wrote them; and
its rule over the last 12 months: a column a month for what it cost, this
finding's month marked, and a row for each month it was found. Click
another month to open that month's finding.

Last, the page lists everything the finding is about, by kind: equipment,
spaces, zones, and sources.

## No findings

When the months shown have no findings, the home page says so. That is
usually good news, but not always:

- **No findings at all**: no inspector reports findings to the project yet.
- **A month is missing**: its inspector has not reported it yet; this month
  fills in as the month goes.
- **A finding names nothing**: what it is about is not in the project's
  model, or not in it by the same ids.
