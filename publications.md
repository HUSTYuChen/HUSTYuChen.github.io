---
layout: page
permalink: /publications/index.html
title: Publications
description: Publications, manuscripts under review, and theses by Yu Chen.
---

# Publications

Publications, manuscripts under review, and theses. Competition manuscripts are listed under [Awards]({{ '/awards/' | relative_url }}#competition-manuscripts).

<p class="note">Citation counts from OpenAlex.</p>

<!-- Edit paper entries in _data/publications.json. Shared entries also populate the homepage and Awards. -->
<div class="filters filter-bar" data-publication-filters hidden role="group" aria-label="Filter publications by topic">
<button class="active" data-topic="all" aria-pressed="true">All</button>
<button data-topic="transformer" aria-pressed="false">Transformers</button>
<button data-topic="machine" aria-pressed="false">Synchronous machines</button>
<button data-topic="beamline" aria-pressed="false">Proton therapy</button>
<button data-topic="other" aria-pressed="false">Other research</button>
<button data-topic="thesis" aria-pressed="false">Theses</button>
</div>

<div data-publication-groups>
{% for group in site.data.publication_groups %}
{% assign papers = site.data.publications | where: 'group', group.key %}
<section class="publication-group" data-group="{{ group.key }}">
<h2 class="publication-heading">{{ group.title }} <span class="publication-count">{{ papers.size }}</span></h2>
<ul class="paper-list">
{% for publication in papers %}{% include publication-item.html paper=publication %}{% endfor %}
</ul>
</section>
{% endfor %}
</div>
