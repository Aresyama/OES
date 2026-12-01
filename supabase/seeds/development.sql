-- =============================================================================
-- DEVELOPMENT SEED (fictional). Generated from src/prototype by devSeed.ts.
-- Apply ONLY to the development project (njrhqkhmeipbuqptesyx). Never to production.
-- Idempotent: fixed UUIDs with upserts. Contains no real people, emails or registrants.
-- The demonstration conference dates and content are illustrative, not official.
-- =============================================================================
begin;
-- k(key): deterministic UUID v5 for a readable fixture key (requires uuid-ossp).
create function pg_temp.k(key text) returns uuid language sql immutable as
  $$ select extensions.uuid_generate_v5('6f1c2b0e-8a1d-4c55-9e1a-2f6b7c3d9e01'::uuid, key) $$;
-- Organizations
insert into public.organizations (id, name, slug, status) values
  (pg_temp.k('org:conferenceapp-dev'), 'ConferenceApp Development (fictional)', 'conferenceapp-dev', 'active'),
  (pg_temp.k('org:isolation-test'), 'Isolation Test Organization (fictional)', 'isolation-test-org', 'active')
on conflict (id) do update set name = excluded.name, slug = excluded.slug, status = excluded.status;

-- Demonstration conference (illustrative dates; official dates are not yet announced)
insert into public.conferences (id, organization_id, slug, name, short_name, year, description, location, time_zone, start_date, end_date, logo_url, primary_color, secondary_color, accent_color, subtle_color, background_color, welcome_message, registration_url, contact_name, contact_email, evaluation_url, status) values
  (pg_temp.k('conf:oes2027'), pg_temp.k('org:conferenceapp-dev'), 'oes2027', 'Outdoor Economy Summit 2027', 'Outdoor Economy Summit', 2027, 'Fictional demonstration conference for development and testing. Dates, sessions, people and organizations are illustrative and do not represent confirmed Outdoor Economy Summit information.', 'Arcata, California', 'America/Los_Angeles', '2027-10-05', '2027-10-07', null, '#173C34', '#286052', '#D5A052', '#DCE9DF', '#F7F8F4', 'Welcome to the Outdoor Economy Summit. Explore three days of conversations, collaboration and hands-on learning focused on strengthening outdoor recreation economies, supporting thriving communities and connecting people to the outdoors.', null, null, null, null, 'published')
on conflict (id) do update set organization_id = excluded.organization_id, slug = excluded.slug, name = excluded.name, short_name = excluded.short_name, year = excluded.year, description = excluded.description, location = excluded.location, time_zone = excluded.time_zone, start_date = excluded.start_date, end_date = excluded.end_date, logo_url = excluded.logo_url, primary_color = excluded.primary_color, secondary_color = excluded.secondary_color, accent_color = excluded.accent_color, subtle_color = excluded.subtle_color, background_color = excluded.background_color, welcome_message = excluded.welcome_message, registration_url = excluded.registration_url, contact_name = excluded.contact_name, contact_email = excluded.contact_email, evaluation_url = excluded.evaluation_url, status = excluded.status;

-- Days
insert into public.conference_days (id, conference_id, date, day_number, title, description, status) values
  (pg_temp.k('oes2027:day:d1'), pg_temp.k('conf:oes2027'), '2027-10-05', 1, 'Connect and Explore', null, 'published'),
  (pg_temp.k('oes2027:day:d2'), pg_temp.k('conf:oes2027'), '2027-10-06', 2, 'Learn and Collaborate', null, 'published'),
  (pg_temp.k('oes2027:day:d3'), pg_temp.k('conf:oes2027'), '2027-10-07', 3, 'Build and Act', null, 'published')
on conflict (id) do update set conference_id = excluded.conference_id, date = excluded.date, day_number = excluded.day_number, title = excluded.title, description = excluded.description, status = excluded.status;

-- Session types
insert into public.session_types (id, conference_id, name, description, display_order, status) values
  (pg_temp.k('oes2027:type:keynote'), pg_temp.k('conf:oes2027'), 'Keynote', null, 1, 'published'),
  (pg_temp.k('oes2027:type:panel'), pg_temp.k('conf:oes2027'), 'Panel Discussion', null, 2, 'published'),
  (pg_temp.k('oes2027:type:presentation'), pg_temp.k('conf:oes2027'), 'Presentation', null, 3, 'published'),
  (pg_temp.k('oes2027:type:workshop'), pg_temp.k('conf:oes2027'), 'Workshop', null, 4, 'published'),
  (pg_temp.k('oes2027:type:networking'), pg_temp.k('conf:oes2027'), 'Networking', null, 5, 'published'),
  (pg_temp.k('oes2027:type:meal'), pg_temp.k('conf:oes2027'), 'Meal', null, 6, 'published'),
  (pg_temp.k('oes2027:type:field-experience'), pg_temp.k('conf:oes2027'), 'Field Experience', null, 7, 'published'),
  (pg_temp.k('oes2027:type:registration'), pg_temp.k('conf:oes2027'), 'Registration', null, 8, 'published'),
  (pg_temp.k('oes2027:type:break'), pg_temp.k('conf:oes2027'), 'Break', null, 9, 'published'),
  (pg_temp.k('oes2027:type:closing'), pg_temp.k('conf:oes2027'), 'Closing Session', null, 10, 'published')
on conflict (id) do update set conference_id = excluded.conference_id, name = excluded.name, description = excluded.description, display_order = excluded.display_order, status = excluded.status;

-- Tracks
insert into public.tracks (id, conference_id, name, description, color, display_order, status) values
  (pg_temp.k('oes2027:track:trk-econ'), pg_temp.k('conf:oes2027'), 'Economic Development', null, null, 1, 'published'),
  (pg_temp.k('oes2027:track:trk-rec'), pg_temp.k('conf:oes2027'), 'Outdoor Recreation', null, null, 2, 'published'),
  (pg_temp.k('oes2027:track:trk-cons'), pg_temp.k('conf:oes2027'), 'Conservation and Stewardship', null, null, 3, 'published'),
  (pg_temp.k('oes2027:track:trk-comm'), pg_temp.k('conf:oes2027'), 'Community and Access', null, null, 4, 'published'),
  (pg_temp.k('oes2027:track:trk-tour'), pg_temp.k('conf:oes2027'), 'Tourism and Destination Management', null, null, 5, 'published'),
  (pg_temp.k('oes2027:track:trk-work'), pg_temp.k('conf:oes2027'), 'Workforce Development', null, null, 6, 'published'),
  (pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('conf:oes2027'), 'General Programming', null, null, 7, 'published')
on conflict (id) do update set conference_id = excluded.conference_id, name = excluded.name, description = excluded.description, color = excluded.color, display_order = excluded.display_order, status = excluded.status;

-- Venues (illustrative; no addresses or coordinates)
insert into public.venues (id, conference_id, name, description, status, display_order) values
  (pg_temp.k('oes2027:venue:ven-center'), pg_temp.k('conf:oes2027'), 'Summit Conference Center', 'The primary demonstration conference venue, hosting keynote presentations, breakout sessions, networking activities and conference registration. Illustrative location; confirmed venue information will be provided later.', 'published', 1),
  (pg_temp.k('oes2027:venue:ven-outdoor'), pg_temp.k('conf:oes2027'), 'Outdoor Learning Site', 'A demonstration location representing outdoor learning and experiential conference programming. Illustrative location; confirmed venue information will be provided later.', 'published', 2),
  (pg_temp.k('oes2027:venue:ven-reception'), pg_temp.k('conf:oes2027'), 'Networking Reception Venue', 'A demonstration location representing an evening networking event. Illustrative location; confirmed venue information will be provided later.', 'published', 3)
on conflict (id) do update set conference_id = excluded.conference_id, name = excluded.name, description = excluded.description, status = excluded.status, display_order = excluded.display_order;

-- Rooms
insert into public.rooms (id, conference_id, venue_id, name, status, display_order) values
  (pg_temp.k('oes2027:room:rm-main'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-center'), 'Main Hall', 'published', 1),
  (pg_temp.k('oes2027:room:rm-redwood'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-center'), 'Redwood Room', 'published', 2),
  (pg_temp.k('oes2027:room:rm-coastal'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-center'), 'Coastal Room', 'published', 3),
  (pg_temp.k('oes2027:room:rm-community'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-center'), 'Community Room', 'published', 4),
  (pg_temp.k('oes2027:room:rm-lobby'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-center'), 'Conference Lobby', 'published', 5),
  (pg_temp.k('oes2027:room:rm-field'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-outdoor'), 'Field Meeting Area', 'published', 6),
  (pg_temp.k('oes2027:room:rm-workshop'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-outdoor'), 'Outdoor Workshop Area', 'published', 7),
  (pg_temp.k('oes2027:room:rm-reception'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:venue:ven-reception'), 'Reception Area', 'published', 8)
on conflict (id) do update set conference_id = excluded.conference_id, venue_id = excluded.venue_id, name = excluded.name, status = excluded.status, display_order = excluded.display_order;

-- Speakers (fictional)
insert into public.speakers (id, conference_id, first_name, last_name, professional_title, organization, biography, featured, status) values
  (pg_temp.k('oes2027:speaker:spk-morgan-reed'), pg_temp.k('conf:oes2027'), 'Morgan', 'Reed', 'Director of Regional Economic Initiatives', 'Redwood Regional Development Collaborative', 'Morgan works with communities and regional partners to develop strategies that support resilient local economies. Their professional interests include outdoor recreation investment, community development and cross-sector collaboration.', true, 'published'),
  (pg_temp.k('oes2027:speaker:spk-alex-rivera'), pg_temp.k('conf:oes2027'), 'Alex', 'Rivera', 'Community Development Strategist', 'North Coast Community Futures', 'Alex supports community-driven economic development initiatives, with an emphasis on practical implementation, infrastructure investment and collaborative planning.', true, 'published'),
  (pg_temp.k('oes2027:speaker:spk-jordan-ellis'), pg_temp.k('conf:oes2027'), 'Jordan', 'Ellis', 'Director of Outdoor Access Programs', 'Open Outdoors Collaborative', 'Jordan develops programs that reduce barriers to outdoor recreation and strengthen community participation. Their work focuses on inclusive programming, partnerships and equitable access.', true, 'published'),
  (pg_temp.k('oes2027:speaker:spk-taylor-brooks'), pg_temp.k('conf:oes2027'), 'Taylor', 'Brooks', 'Recreation and Stewardship Specialist', 'Western Landscapes Partnership', 'Taylor works at the intersection of outdoor recreation, conservation and public land stewardship, supporting collaborative approaches to recreation planning and resource management.', false, 'published'),
  (pg_temp.k('oes2027:speaker:spk-casey-morgan'), pg_temp.k('conf:oes2027'), 'Casey', 'Morgan', 'Sustainable Tourism Advisor', 'Coastal Destination Collaborative', 'Casey advises communities and organizations on visitor management, sustainable tourism and destination development that reflects local priorities.', false, 'published'),
  (pg_temp.k('oes2027:speaker:spk-avery-chen'), pg_temp.k('conf:oes2027'), 'Avery', 'Chen', 'Workforce Development Program Manager', 'Outdoor Careers Network', 'Avery develops workforce initiatives that connect education, professional training and employment opportunities within the outdoor recreation sector.', false, 'published'),
  (pg_temp.k('oes2027:speaker:draft-fixture'), pg_temp.k('conf:oes2027'), 'Unpublished', 'Speaker Fixture', 'Draft record for authorization tests', null, null, false, 'draft')
on conflict (id) do update set conference_id = excluded.conference_id, first_name = excluded.first_name, last_name = excluded.last_name, professional_title = excluded.professional_title, organization = excluded.organization, biography = excluded.biography, featured = excluded.featured, status = excluded.status;

-- Sessions
insert into public.sessions (id, conference_id, day_id, type_id, track_id, room_id, title, description, start_at, end_at, notice, status, schedule_status, featured, display_order) values
  (pg_temp.k('oes2027:session:s-d1-registration'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:registration'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-lobby'), 'Registration and Morning Coffee', 'Check in, enjoy morning refreshments and begin connecting with fellow conference participants.', '2027-10-05T08:00:00-07:00', '2027-10-05T09:00:00-07:00', null, 'published', 'scheduled', false, 1),
  (pg_temp.k('oes2027:session:s-d1-welcome'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:presentation'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'Welcome to the Outdoor Economy Summit', 'An introduction to the summit, its goals and the opportunities for collaboration throughout the next three days.', '2027-10-05T09:00:00-07:00', '2027-10-05T09:30:00-07:00', null, 'published', 'scheduled', false, 2),
  (pg_temp.k('oes2027:session:s-d1-keynote'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:keynote'), pg_temp.k('oes2027:track:trk-econ'), pg_temp.k('oes2027:room:rm-main'), 'The Future of the Outdoor Economy', 'Explore emerging opportunities for outdoor recreation to support resilient local economies, strengthen communities and create lasting environmental and social benefits.', '2027-10-05T09:30:00-07:00', '2027-10-05T10:15:00-07:00', null, 'published', 'scheduled', true, 3),
  (pg_temp.k('oes2027:session:s-d1-break'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:break'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-lobby'), 'Morning Networking Break', null, '2027-10-05T10:15:00-07:00', '2027-10-05T10:30:00-07:00', null, 'published', 'scheduled', false, 4),
  (pg_temp.k('oes2027:session:s-d1-resilient'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:panel'), pg_temp.k('oes2027:track:trk-econ'), pg_temp.k('oes2027:room:rm-redwood'), 'Building Resilient Outdoor Economies', 'A discussion of how communities can diversify their economies and build durable partnerships through outdoor recreation.', '2027-10-05T10:30:00-07:00', '2027-10-05T11:30:00-07:00', null, 'published', 'scheduled', false, 5),
  (pg_temp.k('oes2027:session:s-d1-access'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:workshop'), pg_temp.k('oes2027:track:trk-comm'), pg_temp.k('oes2027:room:rm-coastal'), 'Expanding Equitable Access to the Outdoors', 'Identify practical strategies for reducing participation barriers and creating more inclusive outdoor recreation opportunities.', '2027-10-05T10:30:00-07:00', '2027-10-05T11:30:00-07:00', null, 'published', 'scheduled', false, 6),
  (pg_temp.k('oes2027:session:s-d1-partnerships'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:presentation'), pg_temp.k('oes2027:track:trk-cons'), pg_temp.k('oes2027:room:rm-community'), 'Recreation and Conservation Partnerships', 'Examine collaborative approaches that balance recreation demand, ecological stewardship and long-term resource protection.', '2027-10-05T10:30:00-07:00', '2027-10-05T11:30:00-07:00', null, 'published', 'scheduled', false, 7),
  (pg_temp.k('oes2027:session:s-d1-lunch'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:meal'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'Networking Lunch', null, '2027-10-05T11:45:00-07:00', '2027-10-05T13:00:00-07:00', null, 'published', 'scheduled', false, 8),
  (pg_temp.k('oes2027:session:s-d1-destination'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:panel'), pg_temp.k('oes2027:track:trk-tour'), pg_temp.k('oes2027:room:rm-redwood'), 'Destination Development Without Losing Community Identity', 'Discuss how destinations can welcome visitors while maintaining community character, local priorities and environmental values.', '2027-10-05T13:00:00-07:00', '2027-10-05T14:00:00-07:00', null, 'published', 'scheduled', false, 9),
  (pg_temp.k('oes2027:session:s-d1-workforce'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:presentation'), pg_temp.k('oes2027:track:trk-work'), pg_temp.k('oes2027:room:rm-coastal'), 'The Outdoor Industry Workforce', 'Explore workforce needs, career pathways and partnerships supporting the growing outdoor recreation sector.', '2027-10-05T13:00:00-07:00', '2027-10-05T14:00:00-07:00', null, 'published', 'scheduled', false, 10),
  (pg_temp.k('oes2027:session:s-d1-lab'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:workshop'), pg_temp.k('oes2027:track:trk-comm'), pg_temp.k('oes2027:room:rm-community'), 'Community Collaboration Lab', 'Participate in a facilitated workshop focused on developing collaborative solutions to shared community challenges.', '2027-10-05T14:15:00-07:00', '2027-10-05T15:30:00-07:00', null, 'published', 'scheduled', false, 11),
  (pg_temp.k('oes2027:session:s-d1-reflection'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:networking'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'Day One Reflection and Discussion', 'Share insights, identify common challenges and connect with potential collaborators.', '2027-10-05T15:45:00-07:00', '2027-10-05T16:30:00-07:00', null, 'published', 'scheduled', false, 12),
  (pg_temp.k('oes2027:session:s-d1-reception'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:networking'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-reception'), 'Welcome Networking Reception', 'An informal opportunity to meet other conference participants and continue conversations from the day''s programming.', '2027-10-05T17:30:00-07:00', '2027-10-05T19:00:00-07:00', null, 'published', 'scheduled', false, 13),
  (pg_temp.k('oes2027:session:s-d2-coffee'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:networking'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-lobby'), 'Coffee and Community Connections', null, '2027-10-06T08:00:00-07:00', '2027-10-06T09:00:00-07:00', null, 'published', 'scheduled', false, 14),
  (pg_temp.k('oes2027:session:s-d2-keynote'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:keynote'), pg_temp.k('oes2027:track:trk-econ'), pg_temp.k('oes2027:room:rm-main'), 'Investing in Outdoor Recreation Infrastructure', 'Examine the role of infrastructure investment, partnerships and strategic planning in building sustainable outdoor recreation economies.', '2027-10-06T09:00:00-07:00', '2027-10-06T10:00:00-07:00', null, 'published', 'scheduled', true, 15),
  (pg_temp.k('oes2027:session:s-d2-trails'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:presentation'), pg_temp.k('oes2027:track:trk-rec'), pg_temp.k('oes2027:room:rm-redwood'), 'Trail Systems as Community Assets', 'Explore how trail networks contribute to community health, economic activity and regional connectivity.', '2027-10-06T10:15:00-07:00', '2027-10-06T11:15:00-07:00', null, 'published', 'scheduled', false, 16),
  (pg_temp.k('oes2027:session:s-d2-visitor'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:workshop'), pg_temp.k('oes2027:track:trk-tour'), pg_temp.k('oes2027:room:rm-coastal'), 'Visitor Management and Sustainable Tourism', 'Develop approaches for managing visitation while protecting natural resources and supporting positive community outcomes.', '2027-10-06T10:15:00-07:00', '2027-10-06T11:15:00-07:00', null, 'published', 'scheduled', false, 17),
  (pg_temp.k('oes2027:session:s-d2-next-workforce'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:panel'), pg_temp.k('oes2027:track:trk-work'), pg_temp.k('oes2027:room:rm-community'), 'Developing the Next Outdoor Workforce', 'Discuss education, training and mentorship opportunities that prepare individuals for careers in the outdoor sector.', '2027-10-06T10:15:00-07:00', '2027-10-06T11:15:00-07:00', null, 'published', 'scheduled', false, 18),
  (pg_temp.k('oes2027:session:s-d2-lunch'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:meal'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'Networking Lunch', null, '2027-10-06T11:30:00-07:00', '2027-10-06T12:45:00-07:00', null, 'published', 'scheduled', false, 19),
  (pg_temp.k('oes2027:session:s-d2-field'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:field-experience'), pg_temp.k('oes2027:track:trk-rec'), pg_temp.k('oes2027:room:rm-field'), 'Outdoor Recreation Field Experience', 'A demonstration of experiential conference programming focused on recreation infrastructure, stewardship and visitor experiences.', '2027-10-06T13:00:00-07:00', '2027-10-06T15:00:00-07:00', 'Sample notice: participation details will be provided with confirmed event information.', 'published', 'scheduled', false, 20),
  (pg_temp.k('oes2027:session:s-d2-funding'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:presentation'), pg_temp.k('oes2027:track:trk-econ'), pg_temp.k('oes2027:room:rm-redwood'), 'Funding Strategies for Outdoor Recreation Projects', 'Examine funding approaches, partnerships and resource development strategies for outdoor recreation initiatives.', '2027-10-06T13:00:00-07:00', '2027-10-06T14:00:00-07:00', null, 'published', 'scheduled', false, 21),
  (pg_temp.k('oes2027:session:s-d2-impact'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:workshop'), pg_temp.k('oes2027:track:trk-comm'), pg_temp.k('oes2027:room:rm-coastal'), 'Measuring Community Impact', 'Explore practical methods for evaluating the community and economic outcomes of outdoor recreation investments.', '2027-10-06T14:15:00-07:00', '2027-10-06T15:00:00-07:00', null, 'published', 'scheduled', false, 22),
  (pg_temp.k('oes2027:session:s-d2-roundtables'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d2'), pg_temp.k('oes2027:type:networking'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'Regional Partnership Roundtables', 'Small-group discussions connecting participants with shared regional priorities and professional interests.', '2027-10-06T15:30:00-07:00', '2027-10-06T16:30:00-07:00', null, 'published', 'scheduled', false, 23),
  (pg_temp.k('oes2027:session:s-d3-coffee'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d3'), pg_temp.k('oes2027:type:networking'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-lobby'), 'Morning Coffee and Networking', null, '2027-10-07T08:00:00-07:00', '2027-10-07T09:00:00-07:00', null, 'published', 'scheduled', false, 24),
  (pg_temp.k('oes2027:session:s-d3-keynote'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d3'), pg_temp.k('oes2027:type:keynote'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'From Ideas to Implementation', 'Consider how conference conversations can become practical initiatives, meaningful partnerships and measurable community outcomes.', '2027-10-07T09:00:00-07:00', '2027-10-07T09:45:00-07:00', null, 'published', 'scheduled', true, 25),
  (pg_temp.k('oes2027:session:s-d3-action-plan'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d3'), pg_temp.k('oes2027:type:workshop'), pg_temp.k('oes2027:track:trk-econ'), pg_temp.k('oes2027:room:rm-redwood'), 'Creating an Outdoor Economy Action Plan', 'Develop a practical framework for establishing priorities, identifying partners and moving outdoor economy initiatives forward.', '2027-10-07T10:00:00-07:00', '2027-10-07T11:00:00-07:00', null, 'published', 'scheduled', false, 26),
  (pg_temp.k('oes2027:session:s-d3-stewardship'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d3'), pg_temp.k('oes2027:type:panel'), pg_temp.k('oes2027:track:trk-cons'), pg_temp.k('oes2027:room:rm-coastal'), 'Stewardship and Long-Term Sustainability', 'Explore strategies for maintaining recreation infrastructure, supporting conservation and building long-term organizational capacity.', '2027-10-07T10:00:00-07:00', '2027-10-07T11:00:00-07:00', null, 'published', 'scheduled', false, 27),
  (pg_temp.k('oes2027:session:s-d3-careers'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d3'), pg_temp.k('oes2027:type:presentation'), pg_temp.k('oes2027:track:trk-work'), pg_temp.k('oes2027:room:rm-community'), 'Career Pathways and Emerging Opportunities', 'Review opportunities for career development, cross-sector collaboration and expanding participation in the outdoor economy.', '2027-10-07T10:00:00-07:00', '2027-10-07T11:00:00-07:00', null, 'published', 'scheduled', false, 28),
  (pg_temp.k('oes2027:session:s-d3-closing-conversation'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d3'), pg_temp.k('oes2027:type:closing'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'Closing Community Conversation', 'Reflect on key themes, identify opportunities for continued collaboration and share commitments for future action.', '2027-10-07T11:15:00-07:00', '2027-10-07T12:00:00-07:00', null, 'published', 'scheduled', false, 29),
  (pg_temp.k('oes2027:session:s-d3-closing-remarks'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d3'), pg_temp.k('oes2027:type:closing'), pg_temp.k('oes2027:track:trk-gen'), pg_temp.k('oes2027:room:rm-main'), 'Conference Closing Remarks', 'Closing reflections, acknowledgments and information about continuing engagement after the conference.', '2027-10-07T12:00:00-07:00', '2027-10-07T12:15:00-07:00', null, 'published', 'scheduled', false, 30),
  (pg_temp.k('oes2027:session:draft-fixture'), pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:workshop'), null, null, 'Unpublished Session Fixture', 'Draft record for authorization tests.', '2027-10-05T16:00:00-07:00', '2027-10-05T17:00:00-07:00', null, 'draft', 'scheduled', false, 999)
on conflict (id) do update set conference_id = excluded.conference_id, day_id = excluded.day_id, type_id = excluded.type_id, track_id = excluded.track_id, room_id = excluded.room_id, title = excluded.title, description = excluded.description, start_at = excluded.start_at, end_at = excluded.end_at, notice = excluded.notice, status = excluded.status, schedule_status = excluded.schedule_status, featured = excluded.featured, display_order = excluded.display_order;

-- Session speakers
insert into public.session_speakers (conference_id, session_id, speaker_id, display_order) values
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-keynote'), pg_temp.k('oes2027:speaker:spk-morgan-reed'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-resilient'), pg_temp.k('oes2027:speaker:spk-morgan-reed'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-resilient'), pg_temp.k('oes2027:speaker:spk-alex-rivera'), 1),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-access'), pg_temp.k('oes2027:speaker:spk-jordan-ellis'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-partnerships'), pg_temp.k('oes2027:speaker:spk-taylor-brooks'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-destination'), pg_temp.k('oes2027:speaker:spk-casey-morgan'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-destination'), pg_temp.k('oes2027:speaker:spk-alex-rivera'), 1),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-workforce'), pg_temp.k('oes2027:speaker:spk-avery-chen'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-lab'), pg_temp.k('oes2027:speaker:spk-jordan-ellis'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-lab'), pg_temp.k('oes2027:speaker:spk-morgan-reed'), 1),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-keynote'), pg_temp.k('oes2027:speaker:spk-alex-rivera'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-trails'), pg_temp.k('oes2027:speaker:spk-taylor-brooks'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-visitor'), pg_temp.k('oes2027:speaker:spk-casey-morgan'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-next-workforce'), pg_temp.k('oes2027:speaker:spk-avery-chen'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-next-workforce'), pg_temp.k('oes2027:speaker:spk-jordan-ellis'), 1),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-field'), pg_temp.k('oes2027:speaker:spk-taylor-brooks'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-field'), pg_temp.k('oes2027:speaker:spk-casey-morgan'), 1),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-funding'), pg_temp.k('oes2027:speaker:spk-morgan-reed'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d2-impact'), pg_temp.k('oes2027:speaker:spk-alex-rivera'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d3-keynote'), pg_temp.k('oes2027:speaker:spk-jordan-ellis'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d3-action-plan'), pg_temp.k('oes2027:speaker:spk-morgan-reed'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d3-action-plan'), pg_temp.k('oes2027:speaker:spk-alex-rivera'), 1),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d3-stewardship'), pg_temp.k('oes2027:speaker:spk-taylor-brooks'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d3-stewardship'), pg_temp.k('oes2027:speaker:spk-casey-morgan'), 1),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d3-careers'), pg_temp.k('oes2027:speaker:spk-avery-chen'), 0),
  (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:draft-fixture'), pg_temp.k('oes2027:speaker:draft-fixture'), 0)
on conflict (session_id, speaker_id) do update set conference_id = excluded.conference_id, display_order = excluded.display_order;

-- Announcements (fictional, plus draft/scheduled/expired fixtures)
insert into public.announcements (id, conference_id, title, message, priority, status, published_at, expires_at) values
  (pg_temp.k('oes2027:announcement:ann-welcome'), pg_temp.k('conf:oes2027'), 'Welcome to the Summit', 'We''re excited to welcome you to the Outdoor Economy Summit. Explore the conference schedule, build your personal agenda and connect with participating attendees throughout the event.', 'information', 'published', '2026-11-16T09:00:00-08:00', null),
  (pg_temp.k('oes2027:announcement:ann-plan'), pg_temp.k('conf:oes2027'), 'Plan Your Conference Experience', 'Use My Agenda to save sessions you''re interested in attending. You can save overlapping sessions and make your final selections during the conference.', 'information', 'published', '2026-11-23T09:00:00-08:00', null),
  (pg_temp.k('oes2027:announcement:ann-field'), pg_temp.k('conf:oes2027'), 'Field Experience Information', 'Participants interested in outdoor field experiences should review the session details. Confirmed meeting locations and participation instructions will be available with the final conference schedule.', 'update', 'published', '2027-09-27T10:00:00-07:00', null),
  (pg_temp.k('oes2027:announcement:ann-urgent-demo'), pg_temp.k('conf:oes2027'), 'Demonstration Schedule Update', 'This is a sample urgent announcement demonstrating how important conference updates will appear in the application. It does not represent an actual schedule change.', 'urgent', 'published', '2027-10-06T07:30:00-07:00', '2027-10-06T18:00:00-07:00'),
  (pg_temp.k('oes2027:announcement:draft-fixture'), pg_temp.k('conf:oes2027'), 'Draft Announcement Fixture', 'Unpublished announcement used by authorization tests.', 'information', 'draft', null, null),
  (pg_temp.k('oes2027:announcement:expired-fixture'), pg_temp.k('conf:oes2027'), 'Expired Announcement Fixture', 'Expired announcement used by visibility tests.', 'update', 'published', '2026-01-05T09:00:00-08:00', '2026-01-06T09:00:00-08:00')
on conflict (id) do update set conference_id = excluded.conference_id, title = excluded.title, message = excluded.message, priority = excluded.priority, status = excluded.status, published_at = excluded.published_at, expires_at = excluded.expires_at;

-- Resources (coming soon; no links or files)
insert into public.resources (id, conference_id, title, description, kind, url, storage_path, status, availability_status, display_order) values
  (pg_temp.k('oes2027:resource:res-program'), pg_temp.k('conf:oes2027'), 'Conference Program', 'The full conference program will be available to download.', 'document', null, null, 'published', 'coming_soon', 1),
  (pg_temp.k('oes2027:resource:res-presentations'), pg_temp.k('conf:oes2027'), 'Presentation Materials', 'Slides and handouts shared by presenters.', 'document', null, null, 'published', 'coming_soon', 2),
  (pg_temp.k('oes2027:resource:res-evaluation'), pg_temp.k('conf:oes2027'), 'Conference Evaluation', 'Share feedback about your conference experience.', 'evaluation', null, null, 'published', 'coming_soon', 3),
  (pg_temp.k('oes2027:resource:res-post'), pg_temp.k('conf:oes2027'), 'Post-Conference Resources', 'Recordings, summaries and follow-up materials.', 'other', null, null, 'published', 'coming_soon', 4)
on conflict (id) do update set conference_id = excluded.conference_id, title = excluded.title, description = excluded.description, kind = excluded.kind, url = excluded.url, storage_path = excluded.storage_path, status = excluded.status, availability_status = excluded.availability_status, display_order = excluded.display_order;

-- Sponsors (fictional placeholders)
insert into public.sponsors (id, conference_id, name, tier, description, logo_url, website_url, display_order, status) values
  (pg_temp.k('oes2027:sponsor:sp-conference-partner'), pg_temp.k('conf:oes2027'), 'Example Conference Partner', 'Conference Partner', 'Fictional placeholder organization used to demonstrate the sponsor layout.', null, null, 1, 'published'),
  (pg_temp.k('oes2027:sponsor:sp-community-partner'), pg_temp.k('conf:oes2027'), 'Example Community Partner', 'Community Partner', 'Fictional placeholder organization used to demonstrate the sponsor layout.', null, null, 2, 'published'),
  (pg_temp.k('oes2027:sponsor:sp-supporting'), pg_temp.k('conf:oes2027'), 'Example Supporting Organization', 'Supporting Organization', 'Fictional placeholder organization used to demonstrate the sponsor layout.', null, null, 3, 'published')
on conflict (id) do update set conference_id = excluded.conference_id, name = excluded.name, tier = excluded.tier, description = excluded.description, logo_url = excluded.logo_url, website_url = excluded.website_url, display_order = excluded.display_order, status = excluded.status;

-- Conference information (pending placeholders)
insert into public.information_items (id, conference_id, title, category, content, is_pending, display_order, status) values
  (pg_temp.k('oes2027:info:info-registration'), pg_temp.k('conf:oes2027'), 'Registration and Check-In', 'registration', 'Conference registration and payment processing are handled separately from this application. Confirmed registration and check-in information will be provided by conference organizers.', true, 1, 'published'),
  (pg_temp.k('oes2027:info:info-parking'), pg_temp.k('conf:oes2027'), 'Parking and Transportation', 'transportation', 'Confirmed parking, transportation and arrival information will be available before the conference.', true, 2, 'published'),
  (pg_temp.k('oes2027:info:info-accessibility'), pg_temp.k('conf:oes2027'), 'Accessibility', 'accessibility', 'Conference organizers will provide venue accessibility information and accommodation contact details before the event.', true, 3, 'published'),
  (pg_temp.k('oes2027:info:info-wifi'), pg_temp.k('conf:oes2027'), 'Wireless Internet', 'wifi', 'Conference Wi-Fi information will be provided when available.', true, 4, 'published'),
  (pg_temp.k('oes2027:info:info-outdoor'), pg_temp.k('conf:oes2027'), 'Outdoor Activities', 'outdoor_activities', 'Review individual outdoor activity descriptions for confirmed meeting locations, participation requirements and preparation instructions.', true, 5, 'published'),
  (pg_temp.k('oes2027:info:info-support'), pg_temp.k('conf:oes2027'), 'Conference Support', 'support', 'Organizer contact information will be provided before the conference.', true, 6, 'published')
on conflict (id) do update set conference_id = excluded.conference_id, title = excluded.title, category = excluded.category, content = excluded.content, is_pending = excluded.is_pending, display_order = excluded.display_order, status = excluded.status;

-- Isolation and status fixtures (fictional; second organization)
insert into public.conferences (id, organization_id, slug, name, short_name, year, description, location, time_zone, start_date, end_date, status) values
  (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('org:isolation-test'), 'isolation-test-2027', 'Isolation Test Conference 2027', 'Isolation Test', 2027, 'Fictional conference for cross-conference authorization tests.', 'Example City', 'America/New_York', '2027-06-01', '2027-06-02', 'published'),
  (pg_temp.k('conf:draft-sample-2028'), pg_temp.k('org:isolation-test'), 'draft-sample-2028', 'Draft Sample Conference 2028', 'Draft Sample', 2028, 'Fictional unpublished conference fixture.', null, 'Europe/London', null, null, 'draft'),
  (pg_temp.k('conf:archived-sample-2025'), pg_temp.k('org:isolation-test'), 'archived-sample-2025', 'Archived Sample Conference 2025', 'Archived Sample', 2025, 'Fictional archived conference fixture.', null, 'America/Chicago', '2025-05-01', '2025-05-01', 'archived')
on conflict (id) do update set organization_id = excluded.organization_id, slug = excluded.slug, name = excluded.name, short_name = excluded.short_name, year = excluded.year, description = excluded.description, location = excluded.location, time_zone = excluded.time_zone, start_date = excluded.start_date, end_date = excluded.end_date, status = excluded.status;

insert into public.conference_days (id, conference_id, date, day_number, title, status) values
  (pg_temp.k('iso:day:1'), pg_temp.k('conf:isolation-test-2027'), '2027-06-01', 1, 'Isolation Day', 'published'),
  (pg_temp.k('archived:day:1'), pg_temp.k('conf:archived-sample-2025'), '2025-05-01', 1, 'Archived Day', 'published')
on conflict (id) do update set conference_id = excluded.conference_id, date = excluded.date, day_number = excluded.day_number, title = excluded.title, status = excluded.status;

insert into public.session_types (id, conference_id, name, display_order, status) values
  (pg_temp.k('iso:type:presentation'), pg_temp.k('conf:isolation-test-2027'), 'Presentation', 1, 'published'),
  (pg_temp.k('archived:type:1'), pg_temp.k('conf:archived-sample-2025'), 'Presentation', 1, 'published'),
  (pg_temp.k('draft:type:1'), pg_temp.k('conf:draft-sample-2028'), 'Workshop', 1, 'published')
on conflict (id) do update set conference_id = excluded.conference_id, name = excluded.name, display_order = excluded.display_order, status = excluded.status;

insert into public.venues (id, conference_id, name, status, display_order) values
  (pg_temp.k('iso:venue:1'), pg_temp.k('conf:isolation-test-2027'), 'Isolation Test Venue', 'published', 1)
on conflict (id) do update set conference_id = excluded.conference_id, name = excluded.name, status = excluded.status, display_order = excluded.display_order;

insert into public.rooms (id, conference_id, venue_id, name, status, display_order) values
  (pg_temp.k('iso:room:1'), pg_temp.k('conf:isolation-test-2027'), pg_temp.k('iso:venue:1'), 'Isolation Room', 'published', 1)
on conflict (id) do update set conference_id = excluded.conference_id, venue_id = excluded.venue_id, name = excluded.name, status = excluded.status, display_order = excluded.display_order;

insert into public.speakers (id, conference_id, first_name, last_name, status, featured) values
  (pg_temp.k('iso:speaker:1'), pg_temp.k('conf:isolation-test-2027'), 'Isolation', 'Speaker', 'published', false)
on conflict (id) do update set conference_id = excluded.conference_id, first_name = excluded.first_name, last_name = excluded.last_name, status = excluded.status, featured = excluded.featured;

insert into public.sessions (id, conference_id, day_id, type_id, room_id, title, start_at, end_at, status) values
  (pg_temp.k('iso:session:1'), pg_temp.k('conf:isolation-test-2027'), pg_temp.k('iso:day:1'), pg_temp.k('iso:type:presentation'), pg_temp.k('iso:room:1'), 'Isolation Test Session', '2027-06-01T10:00:00-04:00', '2027-06-01T11:00:00-04:00', 'published'),
  (pg_temp.k('archived:session:1'), pg_temp.k('conf:archived-sample-2025'), pg_temp.k('archived:day:1'), pg_temp.k('archived:type:1'), null, 'Archived Session Fixture', '2025-05-01T10:00:00-05:00', '2025-05-01T11:00:00-05:00', 'published')
on conflict (id) do update set conference_id = excluded.conference_id, day_id = excluded.day_id, type_id = excluded.type_id, room_id = excluded.room_id, title = excluded.title, start_at = excluded.start_at, end_at = excluded.end_at, status = excluded.status;

insert into public.session_speakers (conference_id, session_id, speaker_id, display_order) values
  (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('iso:session:1'), pg_temp.k('iso:speaker:1'), 0)
on conflict (session_id, speaker_id) do update set conference_id = excluded.conference_id, display_order = excluded.display_order;

select 'development seed applied' as result,
  (select count(*) from public.sessions) as sessions,
  (select count(*) from public.conferences) as conferences;
commit;