# Westerville Startup Guild

_This website is a directory of small business owner/operators, makers, side hustlers, and service providers located in and around Westerville, Ohio_

## Tech

- Next JS
- Postgres database
- Shared host

## UI

**Anonymous Users**

We will assume that most users will visit the site to find businesses they want to patron. The homepage should feature a prominent search bar with an advanced search option which takes them to a new page. Below the search bar should be some example categories, and below that will be a grid of between 8-20 cards of featured businesses. Below that will be cards featuring pre-set searches, like "newly created businesses", "newly added businesses" and "seasonal businesses". 

Users should be able to search by keyword. Keywords should be super fuzzy by default and match on the business name plus misspellings and synonyms AND words related to the category/industry (for example "bakery" would match if the user searched for "cake", "donut", "baker", "bread", etc. I'm not sure what kind of extra data we'll need to save to acheive this.) - but the user can set it to strict search in advanced search mode. User can filter results based on any data attribute we store. User can set the filter so that the results include or exclude a given criteria -- for example: user could could select "employee owned" for ownership type, and then could set the filter to show only employee owned businesses -or- show all businesses which are NOT employee owned. This should appear as a toggle on the filter itself.

User can view results in a list or a map, and limit results to a given area from their location.

We can assume that most users will not want to create an account. Profiles should be created for anonymous human users, and "profile-type-data" should be collected about them, like their assumed location, based on IP address (or other more accurate signals) and businesses they've viewed previously. Their "user id" should be stored in cookies, and we should inform the user we're using cookies.

**Logged in Users**

Should be able to do anything anonymous users can, but also "like" and "favorite" specific businesses, suggest new businesses, and suggest edits to existing businesses.

**Business Owners**

Business owners are logged in users which own at least one business. Owners can update or delete (unpublish/soft delete) their own business listing without the approval of an administrator.

**Administrators**

Should be able to view and approve new business & change requests. Can comment on, and view existing comments on a business page. Can see related businesses and owner. Can suspend a business page (with a valid reason). An administrator can be demoted to a regular user.

**Super Admin**

Can create new admins, can demote existing admins.

## Data

**Businesses**

- business_name (required)
- industry_category (required, many)
- ownership_type (e.g. Sole Proprietor, Incorporated, Employee Owned, non-profit, franchise, etc.)
- short_description (required, 200 characters max)
- flair (woman owned, minority owned, black owned, LGBTQ friendly)
- website
- socials [Facebook page, Instagram]
- primary_address
- phone (many)
- number_of_locations
- owner_name (?)
- date_founded
- date_added
- added_by (user who added the business)
- number_of_likes (calculated from the business-likes relationship)
- number_of_favorites (calculated from the business-favorites relationship)
- anonymous_user_view_count (find a way to not count robots/scrapers)
- logged_in_user_view_count
- deleted_at

**User**

- username
- password
- admin
- super_admin
- email
- deleted_at
- location (this could simply be zip code, or exact address)

**Views**

- user_id
- business_id

**Likes** indicates businesses which a user likes

- user_id
- business_id

**Favorites** indicates favorite a user's favorite businesses

- user_id
- business_id

**Ownership** indicates when a user owns a business

- user_id
- business_id

**Comments** comments show on a business page, presently only viewable by admins

- user_id
- business_id
- comment_body (large text)
- comment_parent (like a forum, a comment can be a reply to another comment)

**Related** indicates businesses and/or users which are related to each other

- business_id (business 1)
- business_id (business 2)
- user_id
- relation description