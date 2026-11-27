---
layout: layouts/base.njk
title: About
---
# About

## What is India Runs on FOSS?

India Runs on FOSS is a community project that makes it easy to see who in India is choosing open tools over proprietary ones. Every organisation we list shares a public page, often at `/stack`, with an open and honest list of the software it relies on, so others can learn from it, copy it and move to FOSS themselves.

## How it works

1. **Publish a /stack page.** Add a page at `yourdomain.in/stack` listing the tools you use: OS, email, chat, office suite, hosting, analytics, design and more.
2. **Submit it here.** Send us your organisation's details and the link to your /stack page using the [form]({{ '/submit/' | url }}).
3. **Get listed.** We review each submission, and approved organisations appear in the public [directory]({{ '/orgs/' | url }}).

## What we look for

These criteria are a draft. FOSS United will confirm them.

- The organisation is based in or primarily works in India.
- Free and open source software is its primary choice. Some proprietary tools are fine if they are the exception, not the rule.
- The /stack page is public and needs no login.
- It lists the software the organisation actually uses, by category and tool.

New to the idea? A `/stack` page is just a plain page on your site, like `/about` or `/contact`, that documents your tools.

## How the data is shown

An entry says only that the organisation's source page named that software on the date the page was last checked. We do not track what an organisation uses today.

## Open data

Every listed record is in [data.json]({{ '/data.json' | url }}), and new listings are in the [Atom feed]({{ '/feed.xml' | url }}). Content and data are under CC BY-SA 4.0. The site code is under GPL-3.0 at <{{ site.repoUrl }}>.
