O=$(sed -n 's/^O="\(.*\)"$/\1/p' one.sh); timeout 55 node s.js 8226 c.png "[[{$O},'full',480,900],[{$O},'q',480,900],[{$O},'side',480,900]]" 1440 900
